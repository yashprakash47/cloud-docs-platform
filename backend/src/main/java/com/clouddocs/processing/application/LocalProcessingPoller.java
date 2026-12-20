package com.clouddocs.processing.application;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnBean(LocalProcessingMessageSource.class)
@ConditionalOnProperty(name = "clouddocs.processing.local-auto-process", havingValue = "true")
public class LocalProcessingPoller {
    private static final Logger log = LoggerFactory.getLogger(LocalProcessingPoller.class);
    private final ProcessingWorker worker;

    public LocalProcessingPoller(ProcessingWorker worker) {
        this.worker = worker;
    }

    @Scheduled(fixedDelay = 1000)
    public void drainQueue() {
        try {
            while (worker.processNext().isPresent()) {
                // Drain queued local processing messages.
            }
        } catch (Exception exception) {
            log.warn("Local processing poll iteration failed: {}", exception.getMessage());
        }
    }
}
