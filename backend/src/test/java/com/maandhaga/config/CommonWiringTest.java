package com.maandhaga.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.aop.support.AopUtils;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import com.maandhaga.service.MailService;
import com.maandhaga.service.impl.MailServiceImpl;
import com.maandhaga.storage.StorageProperties;

/** Verifies the Spring wiring of the shared infrastructure without a database. */
class CommonWiringTest {

    // Deliberately not @Configuration (lite @Bean classes): keeps component scanning in Spring Boot tests away from them.
    static class MailSenderConfig {
        static final AtomicReference<String> THREAD = new AtomicReference<>();
        static final CountDownLatch SENT = new CountDownLatch(1);

        @Bean
        JavaMailSender javaMailSender() {
            JavaMailSender sender = mock(JavaMailSender.class);
            when(sender.createMimeMessage()).thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
            doAnswer(i -> {
                THREAD.set(Thread.currentThread().getName());
                SENT.countDown();
                return null;
            }).when(sender).send(any(MimeMessage.class));
            return sender;
        }
    }

    @Test
    void mailServiceRunsAsynchronouslyOnTheMailExecutor() throws Exception {
        new ApplicationContextRunner()
                .withUserConfiguration(AsyncConfig.class, MailServiceImpl.class, MailSenderConfig.class)
                .withPropertyValues("maandhaga.mail.enabled=true")
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    MailService mail = ctx.getBean(MailService.class);
                    assertThat(AopUtils.isAopProxy(mail)).as("@Async proxy").isTrue();
                    assertThat(ctx).hasBean(AsyncConfig.MAIL_EXECUTOR);

                    mail.sendWelcome("asha@example.com", "Asha");
                    assertThat(MailSenderConfig.SENT.await(5, TimeUnit.SECONDS)).isTrue();
                    assertThat(MailSenderConfig.THREAD.get()).startsWith("mail-");
                });
    }

    @EnableWebMvc
    @Import(WebConfig.class)
    static class MvcConfig {
        static Path uploadDir;

        @Bean
        StorageProperties storageProperties() {
            StorageProperties p = new StorageProperties();
            p.setUploadDir(uploadDir.toString());
            return p;
        }
    }

    @Test
    void mediaIsServedFromTheUploadDirectoryWithCacheHeaders(@TempDir Path tmp) throws Exception {
        Path uploads = tmp.resolve("uploads");
        Files.createDirectories(uploads.resolve("products"));
        Files.writeString(uploads.resolve("products/pic.png"), "not-really-a-png");
        Files.writeString(tmp.resolve("secret.txt"), "top secret");
        MvcConfig.uploadDir = uploads;

        AnnotationConfigWebApplicationContext ctx = new AnnotationConfigWebApplicationContext();
        ctx.setServletContext(new MockServletContext());
        ctx.register(MvcConfig.class);
        ctx.refresh();
        try {
            MockMvc mvc = MockMvcBuilders.webAppContextSetup(ctx).build();
            mvc.perform(get("/media/products/pic.png"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.allOf(
                            org.hamcrest.Matchers.containsString("max-age=2592000"),
                            org.hamcrest.Matchers.containsString("public"),
                            org.hamcrest.Matchers.containsString("immutable"))));
            mvc.perform(get("/media/products/missing.png")).andExpect(status().isNotFound());
            mvc.perform(get("/media/../secret.txt")).andExpect(status().is4xxClientError());
            mvc.perform(get("/media/products/%2e%2e/%2e%2e/secret.txt")).andExpect(status().is4xxClientError());
        } finally {
            ctx.close();
        }
    }
}
