package com.maandhaga;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class MaandhagaApplication {

    public static void main(String[] args) {
        // The PostgreSQL driver sends the JVM default time zone as a connection parameter, and the server rejects
        // legacy Windows/JDK names such as "Asia/Calcutta" when its tzdata lacks them. All instants are UTC anyway
        // (hibernate.jdbc.time_zone=UTC), so pin the JVM to UTC before anything opens a connection.
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(MaandhagaApplication.class, args);
    }
}
