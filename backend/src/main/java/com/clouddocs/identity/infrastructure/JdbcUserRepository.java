package com.clouddocs.identity.infrastructure;

import com.clouddocs.identity.domain.User;
import com.clouddocs.identity.domain.UserCredentials;
import com.clouddocs.identity.domain.UserStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcUserRepository {

    private final JdbcTemplate jdbcTemplate;

    public JdbcUserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Optional<User> findById(UUID id) {
        List<User> users = jdbcTemplate.query(
                "SELECT id, email, display_name, status, created_at, updated_at FROM users WHERE id = ?",
                this::mapUser,
                id);
        return users.stream().findFirst();
    }

    public Optional<User> findByEmail(String email) {
        List<User> users = jdbcTemplate.query(
                "SELECT id, email, display_name, status, created_at, updated_at FROM users WHERE email = ?",
                this::mapUser,
                email);
        return users.stream().findFirst();
    }

    public Optional<UserCredentials> findCredentialsByEmail(String email) {
        List<UserCredentials> rows = jdbcTemplate.query(
                "SELECT id, email, display_name, status, password_hash, auth_provider, external_subject, created_at, updated_at FROM users WHERE email = ?",
                this::mapCredentials,
                email);
        return rows.stream().findFirst();
    }

    public User insert(String email, String displayName) {
        return insertWithCredentials(email, displayName, null, "LOCAL", null);
    }

    public User insertWithCredentials(String email, String displayName, String passwordHash,
                                      String authProvider, String externalSubject) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO users (id, email, display_name, status, password_hash, auth_provider, external_subject) VALUES (?, ?, ?, ?, ?, ?, ?)",
                id, email, displayName, UserStatus.ACTIVE.name(), passwordHash, authProvider, externalSubject);
        return findById(id).orElseThrow();
    }

    public void updateCredentials(UUID userId, String displayName, String passwordHash,
                                  String authProvider, String externalSubject) {
        jdbcTemplate.update(
                "UPDATE users SET display_name = ?, password_hash = COALESCE(?, password_hash), auth_provider = ?, external_subject = COALESCE(?, external_subject), updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                displayName, passwordHash, authProvider, externalSubject, userId);
    }

    private User mapUser(ResultSet resultSet, int rowNumber) throws SQLException {
        return new User(
                resultSet.getObject("id", UUID.class),
                resultSet.getString("email"),
                resultSet.getString("display_name"),
                UserStatus.valueOf(resultSet.getString("status")),
                resultSet.getTimestamp("created_at").toInstant(),
                resultSet.getTimestamp("updated_at").toInstant());
    }

    private UserCredentials mapCredentials(ResultSet resultSet, int rowNumber) throws SQLException {
        User user = mapUser(resultSet, rowNumber);
        return new UserCredentials(
                user,
                resultSet.getString("password_hash"),
                resultSet.getString("auth_provider"),
                resultSet.getString("external_subject"));
    }
}
