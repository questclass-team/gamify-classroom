using Microsoft.Extensions.Options;
using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Jwt;
using QuestClass.Core.Features.Auth.Shared.Ldap;
using QuestClass.Core.Features.Auth.Shared.RefreshTokens;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Auth.Login
{
    public sealed class LoginHandler
    {
        private readonly ILdapAuthenticator _ldapAuthenticator;
        private readonly IUserRepository _userRepository;
        private readonly IJwtTokenIssuer _tokenIssuer;
        private readonly IRefreshTokenRepository _refreshTokenRepository;
        private readonly IAuditEventRepository _auditEventRepository;
        private readonly BootstrapOptions _bootstrapOptions;
        private readonly RefreshTokenOptions _refreshTokenOptions;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<LoginHandler> _logger;

        public LoginHandler(
            ILdapAuthenticator ldapAuthenticator,
            IUserRepository userRepository,
            IJwtTokenIssuer tokenIssuer,
            IRefreshTokenRepository refreshTokenRepository,
            IAuditEventRepository auditEventRepository,
            IOptions<BootstrapOptions> bootstrapOptions,
            IOptions<RefreshTokenOptions> refreshTokenOptions,
            TimeProvider timeProvider,
            ILogger<LoginHandler> logger)
        {
            _ldapAuthenticator = ldapAuthenticator;
            _userRepository = userRepository;
            _tokenIssuer = tokenIssuer;
            _refreshTokenRepository = refreshTokenRepository;
            _auditEventRepository = auditEventRepository;
            _bootstrapOptions = bootstrapOptions.Value;
            _refreshTokenOptions = refreshTokenOptions.Value;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        public async Task<Result<AuthSession>> HandleAsync(
            LoginRequest request,
            CancellationToken cancellationToken = default)
        {
            var login = User.NormalizeLogin(request.Login);

            // 1. The directory checks the password.
            var directoryUser = await _ldapAuthenticator.AuthenticateAsync(login, request.Password, cancellationToken);

            if (directoryUser is null)
            {
                _logger.LogInformation("Login rejected. Login: {Login}, reason: invalid credentials", login);
                await RecordFailureAsync(login, AuditEvents.LoginFailureReasons.InvalidCredentials, cancellationToken);

                return Result<AuthSession>.Failure(AuthErrors.InvalidCredentials());
            }

            var now = _timeProvider.GetUtcNow();

            // 2. Only accounts imported from CSV may use the system.
            var user = await _userRepository.GetByLoginAsync(login, cancellationToken);

            if (user is null)
            {
                var wasDeleted = await _userRepository.ExistsIncludingDeletedAsync(login, cancellationToken);

                if (wasDeleted || !_bootstrapOptions.IsBootstrapAdmin(login))
                {
                    // A deleted account gets the same answer as one never imported; only the event log tells them apart.
                    var reason = wasDeleted
                        ? AuditEvents.LoginFailureReasons.AccountDeleted
                        : AuditEvents.LoginFailureReasons.AccountNotImported;
                    _logger.LogInformation("Login rejected. Login: {Login}, reason: {Reason}", login, reason);
                    await RecordFailureAsync(login, reason, cancellationToken);

                    return Result<AuthSession>.Failure(AuthErrors.AccountNotImported());
                }

                user = CreateBootstrapAdmin(login, directoryUser, now);
                await _userRepository.AddAsync(user, cancellationToken);

                _logger.LogWarning("Bootstrap admin created. UserId: {UserId}, Login: {Login}", user.Id, login);
            }
            else
            {
                // 3. FR-02: the directory is the source of truth for names.
                ApplyDirectoryNames(user, directoryUser);
                user.LastLoginAt = now;
                await _userRepository.UpdateAsync(user, cancellationToken);
            }

            // 4. Access token with the role from our database (LDAP knows nothing about roles).
            var accessToken = _tokenIssuer.Issue(user);

            // 5. A new session: its refresh token goes to the cookie; the session ends after a fixed time.
            await _refreshTokenRepository.DeleteExpiredAsync(user.Id, now, cancellationToken);

            var sessionExpiresAt = now.AddHours(_refreshTokenOptions.SessionLifetimeHours);
            var (storedToken, issuedToken) = RefreshTokenFactory.Create(user.Id, now, sessionExpiresAt);
            await _refreshTokenRepository.AddAsync(storedToken, cancellationToken);

            _logger.LogInformation("User logged in. UserId: {UserId}, Role: {Role}", user.Id, user.Role.ToApiName());

            return Result<AuthSession>.Success(
                new AuthSession(new AuthResponse(accessToken.Token, user.ToCurrentUserResponse()), issuedToken));
        }

        /// <summary>
        /// Only a login that has never existed: a deleted account must not come back through this shortcut.
        /// </summary>
        /// <summary>
        /// The administrator sees failed logins in the event log. The login is the one that was tried, so it may name
        /// no account at all; <see cref="LoginValidator"/> has already limited it to the characters of a real login.
        /// </summary>
        private Task RecordFailureAsync(string login, string reason, CancellationToken cancellationToken)
        {
            return _auditEventRepository.AddAsync(
                AuditEvents.LoginFailed(login, reason, _timeProvider.GetUtcNow()),
                cancellationToken);
        }

        private static User CreateBootstrapAdmin(string login, LdapUser directoryUser, DateTimeOffset now)
        {
            return new User
            {
                Login = login,
                FirstName = NonEmptyOrDefault(directoryUser.FirstName, login),
                LastName = NonEmptyOrDefault(directoryUser.LastName, string.Empty),
                Role = Role.Admin,
                CreatedAt = now,
                LastLoginAt = now
            };
        }

        /// <summary>Keeps the imported name when the directory has no value for it.</summary>
        private static void ApplyDirectoryNames(User user, LdapUser directoryUser)
        {
            user.FirstName = NonEmptyOrDefault(directoryUser.FirstName, user.FirstName);
            user.LastName = NonEmptyOrDefault(directoryUser.LastName, user.LastName);
        }

        /// <summary>Trimmed directory value cut to the column length, or the fallback when it is empty.</summary>
        private static string NonEmptyOrDefault(string? value, string fallback)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return fallback;
            }

            var trimmed = value.Trim();

            return trimmed.Length <= User.NameMaxLength
                ? trimmed
                : trimmed[..User.NameMaxLength];
        }
    }
}
