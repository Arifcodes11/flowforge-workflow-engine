package com.flowforge.controller;

import com.flowforge.dto.Dtos;

import com.flowforge.entity.UserAccount;
import com.flowforge.repository.UserRepository;
import com.flowforge.security.JwtService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService jwt;

    public AuthController(UserRepository users, PasswordEncoder passwords, JwtService jwt) {
        this.users = users;
        this.passwords = passwords;
        this.jwt = jwt;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public Dtos.AuthResponse register(@Valid @RequestBody Dtos.RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        String name = req.name() == null || req.name().isBlank() ? email.split("@")[0] : req.name().trim();
        UserAccount user = users.save(new UserAccount(email, passwords.encode(req.password()), name));
        return new Dtos.AuthResponse(jwt.issue(user.getId(), email), user.getId(), email, name);
    }

    @PostMapping("/login")
    public Dtos.AuthResponse login(@Valid @RequestBody Dtos.LoginRequest req) {
        UserAccount user = users.findByEmailIgnoreCase(req.email().trim())
                .filter(u -> passwords.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
        return new Dtos.AuthResponse(jwt.issue(user.getId(), user.getEmail()),
                user.getId(), user.getEmail(), user.getName());
    }
}
