package com.maandhaga.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Enables {@code @Scheduled} jobs (currently the unpaid-order expiry in {@code OrderExpiryScheduler}). */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
