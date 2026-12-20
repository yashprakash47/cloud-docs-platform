package com.clouddocs.identity.application;

import com.clouddocs.identity.domain.User;
import com.clouddocs.identity.domain.UserCredentials;
import com.clouddocs.identity.domain.UserStatus;
import com.clouddocs.identity.infrastructure.JdbcUserRepository;
import com.clouddocs.operations.api.AuthenticationRequiredException;
import com.clouddocs.operations.api.InvalidRequestException;
import com.clouddocs.tenancy.application.TenantService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class AuthApplicationService {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final JdbcUserRepository userRepository;
    private final PasswordHasher passwordHasher;
    private final JwtTokenService jwtTokenService;
    private final GoogleOidcVerifier googleOidcVerifier;
    private final TenantService tenantService;
    private final String googleClientId;

    public AuthApplicationService(
            JdbcUserRepository userRepository,
            PasswordHasher passwordHasher,
            JwtTokenService jwtTokenService,
            GoogleOidcVerifier googleOidcVerifier,
            TenantService tenantService,
            @Value("${clouddocs.auth.google.client-id:}") String googleClientId) {
        this.userRepository = userRepository;
        this.passwordHasher = passwordHasher;
        this.jwtTokenService = jwtTokenService;
        this.googleOidcVerifier = googleOidcVerifier;
        this.tenantService = tenantService;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
    }

    public AuthConfig getConfig() {
        return new AuthConfig(true, !googleClientId.isBlank(), googleClientId);
    }

    @Transactional
    public AuthResult register(String rawEmail, String rawPassword, String rawDisplayName) {
        String email = normalizeAndValidateEmail(rawEmail);
        if (rawPassword == null || rawPassword.length() < 8) {
            throw new InvalidRequestException("Password must be at least 8 characters long");
        }
        String displayName = rawDisplayName == null || rawDisplayName.isBlank()
                ? defaultDisplayName(email)
                : rawDisplayName.trim();
        String passwordHash = passwordHasher.hash(rawPassword);

        Optional<UserCredentials> existing = userRepository.findCredentialsByEmail(email);
        User user;
        if (existing.isPresent()) {
            UserCredentials creds = existing.get();
            if (creds.passwordHash() != null && !creds.passwordHash().isBlank()) {
                throw new InvalidRequestException("An account with this email already exists");
            }
            if (creds.user().status() != UserStatus.ACTIVE) {
                throw new AuthenticationRequiredException("User account is inactive");
            }
            userRepository.updateCredentials(creds.user().id(), displayName, passwordHash, "LOCAL", creds.externalSubject());
            user = userRepository.findById(creds.user().id()).orElseThrow();
        } else {
            user = userRepository.insertWithCredentials(email, displayName, passwordHash, "LOCAL", null);
        }

        ensureDefaultWorkspace(user);
        return issueAuthResult(user);
    }

    @Transactional
    public AuthResult login(String rawEmail, String rawPassword) {
        String email = normalizeAndValidateEmail(rawEmail);
        if (rawPassword == null || rawPassword.isEmpty()) {
            throw new AuthenticationRequiredException("Email and password are required");
        }
        UserCredentials creds = userRepository.findCredentialsByEmail(email)
                .orElseThrow(() -> new AuthenticationRequiredException("Invalid email or password"));
        if (creds.user().status() != UserStatus.ACTIVE) {
            throw new AuthenticationRequiredException("User account is inactive");
        }
        if (creds.passwordHash() == null || !passwordHasher.matches(rawPassword, creds.passwordHash())) {
            throw new AuthenticationRequiredException("Invalid email or password");
        }
        ensureDefaultWorkspace(creds.user());
        return issueAuthResult(creds.user());
    }

    @Transactional
    public AuthResult loginWithGoogle(String idToken) {
        if (googleClientId.isBlank()) {
            throw new InvalidRequestException("Google OIDC is not configured on this server");
        }
        GoogleOidcVerifier.GoogleIdentity identity = googleOidcVerifier.verifyIdToken(idToken, googleClientId);
        String email = normalizeAndValidateEmail(identity.email());

        Optional<UserCredentials> existing = userRepository.findCredentialsByEmail(email);
        User user;
        if (existing.isPresent()) {
            UserCredentials creds = existing.get();
            if (creds.user().status() != UserStatus.ACTIVE) {
                throw new AuthenticationRequiredException("User account is inactive");
            }
            userRepository.updateCredentials(creds.user().id(), identity.displayName(), null, "GOOGLE", identity.subject());
            user = userRepository.findById(creds.user().id()).orElseThrow();
        } else {
            user = userRepository.insertWithCredentials(email, identity.displayName(), null, "GOOGLE", identity.subject());
        }
        ensureDefaultWorkspace(user);
        return issueAuthResult(user);
    }

    private void ensureDefaultWorkspace(User user) {
        if (tenantService.findAccessibleTenants(user).isEmpty()) {
            tenantService.createTenant(user, user.displayName() + "'s Workspace");
        }
    }

    private AuthResult issueAuthResult(User user) {
        JwtTokenService.IssuedToken issued = jwtTokenService.issueToken(user);
        return new AuthResult(issued.token(), "Bearer", issued.expiresInSeconds(), user);
    }

    private String normalizeAndValidateEmail(String email) {
        if (email == null || !EMAIL_PATTERN.matcher(email.trim()).matches()) {
            throw new InvalidRequestException("A valid email address is required");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String defaultDisplayName(String email) {
        int at = email.indexOf('@');
        return at > 0 ? email.substring(0, at) : email;
    }

    public record AuthConfig(boolean passwordAuthEnabled, boolean googleOidcEnabled, String googleClientId) {}

    public record AuthResult(String accessToken, String tokenType, long expiresIn, User user) {}
}
