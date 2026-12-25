using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Auth.Login;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Jwt;
using QuestClass.Core.Features.Auth.Shared.Ldap;
using QuestClass.Core.Features.Auth.Shared.RefreshTokens;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Auth.Login
{
    public sealed class LoginHandlerTests
    {
        private const string Password = "haslo";

        private readonly ILdapAuthenticator _ldap = Substitute.For<ILdapAuthenticator>();
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly IJwtTokenIssuer _tokens = Substitute.For<IJwtTokenIssuer>();
        private readonly IRefreshTokenRepository _refreshTokens = Substitute.For<IRefreshTokenRepository>();
        private readonly IAuditEventRepository _auditEvents = Substitute.For<IAuditEventRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 11, 18, 9, 0, 0, TimeSpan.Zero));

        public LoginHandlerTests()
        {
            _tokens.Issue(Arg.Any<User>())
                .Returns(new AccessToken("issued-token", _timeProvider.GetUtcNow().AddMinutes(15)));
        }

        [Fact]
        public async Task HandleAsync_WhenDirectoryRejectsPassword_ShouldReturnUnauthorizedWithoutTouchingDatabase()
        {
            _ldap.AuthenticateAsync("student", "wrong", Arg.Any<CancellationToken>()).Returns((LdapUser?)null);

            var result = await CreateHandler().HandleAsync(new LoginRequest("student", "wrong"));

            result.Error.Type.ShouldBe(ErrorType.Unauthorized);
            result.Error.Code.ShouldBe("Auth.InvalidCredentials");
            await _users.DidNotReceiveWithAnyArgs().GetByLoginAsync(default!);
            _tokens.DidNotReceiveWithAnyArgs().Issue(default!);
        }

        [Fact]
        public async Task HandleAsync_WhenDirectoryRejectsPassword_ShouldLogTheFailedLoginWithoutAnActor()
        {
            _ldap.AuthenticateAsync("student", "wrong", Arg.Any<CancellationToken>()).Returns((LdapUser?)null);

            await CreateHandler().HandleAsync(new LoginRequest(" Student ", "wrong"));

            await _auditEvents.Received(1).AddAsync(
                Arg.Is<AuditEvent>(auditEvent =>
                    auditEvent.Type == AuditEventTypes.LoginFailed &&
                    auditEvent.ActorId == null &&
                    auditEvent.At == _timeProvider.GetUtcNow() &&
                    auditEvent.Details == """{"login":"student","reason":"invalid_credentials"}"""),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenAccountWasNotImported_ShouldLogTheFailedLoginWithTheReason()
        {
            DirectoryAccepts("nowy", new LdapUser("Nowy", "Użytkownik"));

            await CreateHandler().HandleAsync(new LoginRequest("nowy", Password));

            await _auditEvents.Received(1).AddAsync(
                Arg.Is<AuditEvent>(auditEvent =>
                    auditEvent.Type == AuditEventTypes.LoginFailed &&
                    auditEvent.Details == """{"login":"nowy","reason":"account_not_imported"}"""),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenLoginSucceeds_ShouldLogNothing()
        {
            DirectoryAccepts("student", new LdapUser("Jan", "Kowalski"));
            _users.GetByLoginAsync("student", Arg.Any<CancellationToken>()).Returns(ImportedUser("student", Role.Student));

            (await CreateHandler().HandleAsync(new LoginRequest("student", Password))).IsSuccess.ShouldBeTrue();

            await _auditEvents.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        [Fact]
        public async Task HandleAsync_WhenAccountWasNotImported_ShouldReturnForbidden()
        {
            DirectoryAccepts("nowy", new LdapUser("Nowy", "Użytkownik"));

            var result = await CreateHandler().HandleAsync(new LoginRequest("nowy", Password));

            result.Error.Type.ShouldBe(ErrorType.Forbidden);
            result.Error.Code.ShouldBe("Auth.AccountNotImported");
            await _users.DidNotReceiveWithAnyArgs().AddAsync(default!);
            _tokens.DidNotReceiveWithAnyArgs().Issue(default!);
        }

        [Fact]
        public async Task HandleAsync_WhenUserIsImported_ShouldReturnTokenAndUser()
        {
            var user = ImportedUser("nauczyciel", Role.Teacher);
            DirectoryAccepts("nauczyciel", new LdapUser("Jan", "Kowalski"));
            _users.GetByLoginAsync("nauczyciel", Arg.Any<CancellationToken>()).Returns(user);

            var result = await CreateHandler().HandleAsync(new LoginRequest("nauczyciel", Password));

            result.IsSuccess.ShouldBeTrue();
            result.Value.Response.AccessToken.ShouldBe("issued-token");
            result.Value.Response.User.ShouldBe(new CurrentUserResponse(user.Id, "nauczyciel", "Jan Kowalski", "teacher"));
        }

        [Fact]
        public async Task HandleAsync_ShouldNormalizeLoginBeforeAskingTheDirectory()
        {
            DirectoryAccepts("student", new LdapUser("Ewa", "Nowak"));
            _users.GetByLoginAsync("student", Arg.Any<CancellationToken>()).Returns(ImportedUser("student"));

            var result = await CreateHandler().HandleAsync(new LoginRequest("  Student ", Password));

            result.IsSuccess.ShouldBeTrue();
            await _ldap.Received(1).AuthenticateAsync("student", Password, Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_ShouldUpdateNamesFromDirectoryAndLastLoginTime()
        {
            var user = ImportedUser("mwisniewski", firstName: "Marek", lastName: "Wisniewski");
            DirectoryAccepts("mwisniewski", new LdapUser("Marek", "Wiśniewski"));
            _users.GetByLoginAsync("mwisniewski", Arg.Any<CancellationToken>()).Returns(user);

            await CreateHandler().HandleAsync(new LoginRequest("mwisniewski", Password));

            user.LastName.ShouldBe("Wiśniewski");
            user.LastLoginAt.ShouldBe(_timeProvider.GetUtcNow());
            await _users.Received(1).UpdateAsync(user, Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenDirectoryHasNoNames_ShouldKeepImportedNames()
        {
            var user = ImportedUser("student", firstName: "Ewa", lastName: "Nowak");
            DirectoryAccepts("student", new LdapUser(null, "  "));
            _users.GetByLoginAsync("student", Arg.Any<CancellationToken>()).Returns(user);

            await CreateHandler().HandleAsync(new LoginRequest("student", Password));

            user.FirstName.ShouldBe("Ewa");
            user.LastName.ShouldBe("Nowak");
        }

        [Fact]
        public async Task HandleAsync_WhenBootstrapAdminLogsInFirstTime_ShouldCreateAdmin()
        {
            DirectoryAccepts("admin", new LdapUser("Anna", "Administratorka"));

            var result = await CreateHandler(bootstrapAdmins: "admin").HandleAsync(new LoginRequest("admin", Password));

            result.IsSuccess.ShouldBeTrue();
            result.Value.Response.User.Role.ShouldBe("admin");
            result.Value.Response.User.DisplayName.ShouldBe("Anna Administratorka");
            await _users.Received(1).AddAsync(
                Arg.Is<User>(user => user.Login == "admin" && user.Role == Role.Admin),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenBootstrapAdminAccountWasDeleted_ShouldReturnForbidden()
        {
            DirectoryAccepts("admin", new LdapUser("Anna", "Administratorka"));
            _users.ExistsIncludingDeletedAsync("admin", Arg.Any<CancellationToken>()).Returns(true);

            var result = await CreateHandler(bootstrapAdmins: "admin").HandleAsync(new LoginRequest("admin", Password));

            result.Error.Type.ShouldBe(ErrorType.Forbidden);
            await _users.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountWasDeleted_ShouldAnswerAsForAnUnknownAccountButLogWhy()
        {
            DirectoryAccepts("kwojcik", new LdapUser("Katarzyna", "Wójcik"));
            _users.ExistsIncludingDeletedAsync("kwojcik", Arg.Any<CancellationToken>()).Returns(true);

            var result = await CreateHandler().HandleAsync(new LoginRequest("kwojcik", Password));

            result.Error.Code.ShouldBe("Auth.AccountNotImported");
            _tokens.DidNotReceiveWithAnyArgs().Issue(default!);
            await _auditEvents.Received(1).AddAsync(
                Arg.Is<AuditEvent>(auditEvent =>
                    auditEvent.Details == """{"login":"kwojcik","reason":"account_deleted"}"""),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenBootstrapAdminAlreadyExists_ShouldKeepItsRole()
        {
            // The database is the source of truth: an imported "admin" login that is a student stays a student.
            DirectoryAccepts("admin", new LdapUser("Anna", "Administratorka"));
            _users.GetByLoginAsync("admin", Arg.Any<CancellationToken>()).Returns(ImportedUser("admin", Role.Student));

            var result = await CreateHandler(bootstrapAdmins: "admin").HandleAsync(new LoginRequest("admin", Password));

            result.Value.Response.User.Role.ShouldBe("student");
            await _users.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        [Fact]
        public async Task HandleAsync_ShouldStartEightHourSessionWithHashedRefreshToken()
        {
            var user = ImportedUser("student");
            DirectoryAccepts("student", new LdapUser("Ewa", "Nowak"));
            _users.GetByLoginAsync("student", Arg.Any<CancellationToken>()).Returns(user);

            var result = await CreateHandler().HandleAsync(new LoginRequest("student", Password));

            var issued = result.Value.RefreshToken.ShouldNotBeNull();
            issued.ExpiresAt.ShouldBe(_timeProvider.GetUtcNow().AddHours(8));
            await _refreshTokens.Received(1).AddAsync(
                Arg.Is<RefreshToken>(stored =>
                    stored.UserId == user.Id
                    && stored.TokenHash == RefreshTokenGenerator.Hash(issued.Token)
                    && stored.ExpiresAt == issued.ExpiresAt
                    && stored.RevokedAt == null),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_ShouldRemoveTheUsersExpiredSessions()
        {
            var user = ImportedUser("student");
            DirectoryAccepts("student", new LdapUser("Ewa", "Nowak"));
            _users.GetByLoginAsync("student", Arg.Any<CancellationToken>()).Returns(user);

            await CreateHandler().HandleAsync(new LoginRequest("student", Password));

            await _refreshTokens.Received(1).DeleteExpiredAsync(
                user.Id,
                _timeProvider.GetUtcNow(),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenLoginFails_ShouldNotStartASession()
        {
            DirectoryAccepts("nowy", new LdapUser("Nowy", "Użytkownik"));

            await CreateHandler().HandleAsync(new LoginRequest("nowy", Password));

            await _refreshTokens.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        private LoginHandler CreateHandler(string bootstrapAdmins = "")
        {
            return new LoginHandler(
                _ldap,
                _users,
                _tokens,
                _refreshTokens,
                _auditEvents,
                Options.Create(new BootstrapOptions { AdminLogins = bootstrapAdmins }),
                Options.Create(new RefreshTokenOptions()),
                _timeProvider,
                NullLogger<LoginHandler>.Instance);
        }

        private void DirectoryAccepts(string login, LdapUser directoryUser)
        {
            _ldap.AuthenticateAsync(login, Password, Arg.Any<CancellationToken>()).Returns(directoryUser);
        }

        private static User ImportedUser(
            string login,
            Role role = Role.Student,
            string firstName = "Ewa",
            string lastName = "Nowak")
        {
            return new User
            {
                Login = login,
                FirstName = firstName,
                LastName = lastName,
                Role = role,
                CreatedAt = DateTimeOffset.UtcNow.AddDays(-7)
            };
        }
    }
}
