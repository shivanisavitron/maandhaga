package com.maandhaga.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataIntegrityViolationException;

import com.maandhaga.entity.NewsletterSubscriber;
import com.maandhaga.entity.enums.NewsletterStatus;
import com.maandhaga.repository.NewsletterSubscriberRepository;
import com.maandhaga.security.TooManyRequestsException;
import com.maandhaga.service.MailService;
import com.maandhaga.service.cms.NewsletterService;

/** Unit test: the welcome mail goes out exactly when an address becomes subscribed. */
class CmsNewsletterServiceTest {

    private NewsletterSubscriberRepository repository;
    private MailService mail;
    private NewsletterService service;

    @BeforeEach
    void setUp() {
        repository = mock(NewsletterSubscriberRepository.class);
        mail = mock(MailService.class);
        service = new NewsletterService(repository, mail);
        when(repository.findByEmailIgnoreCase(anyString())).thenReturn(Optional.empty());
    }

    @Test
    void newAddressIsStoredNormalisedAndWelcomed() {
        var response = service.subscribe("  New@Example.COM ", "1.1.1.1");
        assertThat(response.subscribed()).isTrue();
        ArgumentCaptor<NewsletterSubscriber> saved = ArgumentCaptor.forClass(NewsletterSubscriber.class);
        verify(repository).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("new@example.com");
        assertThat(saved.getValue().getStatus()).isEqualTo(NewsletterStatus.SUBSCRIBED);
        assertThat(saved.getValue().getSubscribedAt()).isNotNull();
        verify(mail).sendNewsletterWelcome("new@example.com");
    }

    @Test
    void alreadySubscribedChangesNothingAndSendsNoMail() {
        NewsletterSubscriber existing = new NewsletterSubscriber();
        existing.setEmail("a@example.com");
        existing.setStatus(NewsletterStatus.SUBSCRIBED);
        when(repository.findByEmailIgnoreCase("a@example.com")).thenReturn(Optional.of(existing));

        assertThat(service.subscribe("a@example.com", "1.1.1.2").subscribed()).isTrue();
        verify(repository, never()).save(any());
        verify(repository, never()).saveAndFlush(any());
        verifyNoInteractions(mail);
    }

    @Test
    void unsubscribedAddressIsResubscribedAndWelcomedAgain() {
        NewsletterSubscriber existing = new NewsletterSubscriber();
        existing.setEmail("b@example.com");
        existing.setStatus(NewsletterStatus.UNSUBSCRIBED);
        existing.setSubscribedAt(Instant.parse("2020-01-01T00:00:00Z"));
        existing.setUnsubscribedAt(Instant.parse("2021-01-01T00:00:00Z"));
        when(repository.findByEmailIgnoreCase("b@example.com")).thenReturn(Optional.of(existing));

        service.subscribe("B@example.com", "1.1.1.3");
        assertThat(existing.getStatus()).isEqualTo(NewsletterStatus.SUBSCRIBED);
        assertThat(existing.getUnsubscribedAt()).isNull();
        assertThat(existing.getSubscribedAt()).isAfter(Instant.parse("2022-01-01T00:00:00Z"));
        verify(repository).save(existing);
        verify(mail).sendNewsletterWelcome("b@example.com");
    }

    @Test
    void concurrentInsertOfTheSameAddressIsASilentSuccess() {
        when(repository.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("duplicate"));
        assertThat(service.subscribe("c@example.com", "1.1.1.4").subscribed()).isTrue();
        verifyNoInteractions(mail);
    }

    @Test
    void perIpLimitIsEnforcedAndOtherIpsAreIndependent() {
        for (int i = 0; i < 10; i++) {
            service.subscribe("u" + i + "@example.com", "9.9.9.9");
        }
        assertThatThrownBy(() -> service.subscribe("late@example.com", "9.9.9.9"))
                .isInstanceOf(TooManyRequestsException.class);
        verify(mail, times(10)).sendNewsletterWelcome(anyString());
        service.subscribe("fine@example.com", "8.8.8.8");
        verify(mail, times(11)).sendNewsletterWelcome(anyString());
    }
}
