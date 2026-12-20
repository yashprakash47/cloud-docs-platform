package com.clouddocs.identity.application;

import com.clouddocs.identity.domain.User;
import com.clouddocs.identity.domain.UserStatus;
import com.clouddocs.identity.infrastructure.JdbcUserRepository;
import com.clouddocs.operations.api.AuthenticationRequiredException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class JwtAuthenticationService implements AuthenticationService {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final JwtTokenService jwtTokenService;
    private final JdbcUserRepository userRepository;
    private final UserService userService;
    private final boolean allowLegacyHeader;
    private final String legacyUserHeader;
    private final boolean legacyAutoProvision;

    public JwtAuthenticationService(
            JwtTokenService jwtTokenService,
            JdbcUserRepository userRepository,
            UserService userService,
            @Value("${clouddocs.auth.allow-legacy-header:false}") boolean allowLegacyHeader,
            @Value("${clouddocs.auth.local.user-header:X-User-Email}") String legacyUserHeader,
            @Value("${clouddocs.auth.local.auto-provision:false}") boolean legacyAutoProvision) {
        this.jwtTokenService = jwtTokenService;
        this.userRepository = userRepository;
        this.userService = userService;
        this.allowLegacyHeader = allowLegacyHeader;
        this.legacyUserHeader = legacyUserHeader;
        this.legacyAutoProvision = legacyAutoProvision;
    }

    @Override
    public User requireCurrentUser(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && !authHeader.isBlank()) {
            if (authHeader.regionMatches(true, 0, "Bearer ", 0, 7)) {
                String token = authHeader.substring(7).trim();
                JwtTokenService.JwtClaims claims = jwtTokenService.verifyToken(token);
                User user = userRepository.findById(claims.userId())
                        .orElseThrow(() -> new AuthenticationRequiredException("User account no longer exists"));
                if (user.status() != UserStatus.ACTIVE) {
                    throw new AuthenticationRequiredException("User is inactive");
                }
                return user;
            }
            throw new AuthenticationRequiredException("Authorization header must use Bearer token");
        }

        if (allowLegacyHeader) {
            String email = request.getHeader(legacyUserHeader);
            if (email != null && EMAIL_PATTERN.matcher(email.trim()).matches()) {
                User user = legacyAutoProvision
                        ? userService.provisionLocalUser(email)
                        : userService.findByEmail(email)
                                .orElseThrow(() -> new AuthenticationRequiredException("User is not provisioned"));
                if (user.status() != UserStatus.ACTIVE) {
                    throw new AuthenticationRequiredException("User is inactive");
                }
                return user;
            }
        }

        throw new AuthenticationRequiredException("A valid Bearer token is required");
    }
}
