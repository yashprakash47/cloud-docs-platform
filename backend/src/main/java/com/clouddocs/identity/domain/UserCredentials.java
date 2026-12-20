package com.clouddocs.identity.domain;

public record UserCredentials(
        User user,
        String passwordHash,
        String authProvider,
        String externalSubject) {
}
