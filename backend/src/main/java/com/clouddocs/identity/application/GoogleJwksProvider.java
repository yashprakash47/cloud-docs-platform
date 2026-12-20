package com.clouddocs.identity.application;

import java.security.interfaces.RSAPublicKey;
import java.util.Optional;

public interface GoogleJwksProvider {
    Optional<RSAPublicKey> findKey(String keyId);
}
