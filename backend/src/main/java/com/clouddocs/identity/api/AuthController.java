package com.clouddocs.identity.api;

import com.clouddocs.identity.application.AuthApplicationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthApplicationService authService;

    public AuthController(AuthApplicationService authService) {
        this.authService = authService;
    }

    @GetMapping("/config")
    public AuthApplicationService.AuthConfig config() {
        return authService.getConfig();
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthApplicationService.AuthResult register(@Valid @RequestBody RegisterRequest body) {
        return authService.register(body.email(), body.password(), body.displayName());
    }

    @PostMapping("/login")
    public AuthApplicationService.AuthResult login(@Valid @RequestBody LoginRequest body) {
        return authService.login(body.email(), body.password());
    }

    @PostMapping("/google")
    public AuthApplicationService.AuthResult googleLogin(@Valid @RequestBody GoogleLoginRequest body) {
        return authService.loginWithGoogle(body.idToken());
    }

    public record RegisterRequest(
            @NotBlank @Size(max = 320) String email,
            @NotBlank @Size(min = 8, max = 128) String password,
            @Size(max = 200) String displayName) {}

    public record LoginRequest(
            @NotBlank @Size(max = 320) String email,
            @NotBlank @Size(max = 128) String password) {}

    public record GoogleLoginRequest(
            @NotBlank String idToken) {}
}
