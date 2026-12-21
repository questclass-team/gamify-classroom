using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.RestoreAccount;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Users.RestoreAccount
{
    public sealed class RestoreAccountHandlerTests
    {
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 12, 21, 10, 0, 0, TimeSpan.Zero));
        private readonly RestoreAccountHandler _handler;
        private readonly Guid _adminId = Guid.CreateVersion7();

        public RestoreAccountHandlerTests()
        {
            _handler = new RestoreAccountHandler(_users, _groups, _timeProvider, NullLogger<RestoreAccountHandler>.Instance);
            _groups.GetAccountGroupsAsync(default).ReturnsForAnyArgs([]);
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountIsDeleted_ShouldRestoreItRecordItAndReturnItAsItIsNow()
        {
            var deleted = Account(deletedAt: _timeProvider.GetUtcNow().AddDays(-1));
            var restored = Account(id: deleted.Id);
            _users.GetByLoginIncludingDeletedAsync("kwojcik", Arg.Any<CancellationToken>()).Returns(deleted, restored);
            _users.TryRestoreAsync(default, default!).ReturnsForAnyArgs(true);

            var result = await _handler.HandleAsync(_adminId, "kwojcik");

            result.Value.DeletedAt.ShouldBeNull();
            await _users.Received(1).TryRestoreAsync(
                deleted.Id,
                Arg.Is<AuditEvent>(auditEvent =>
                    auditEvent.Type == AuditEventTypes.AccountRestored &&
                    auditEvent.ActorId == _adminId &&
                    auditEvent.TargetId == deleted.Id.ToString()),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountIsActive_ShouldReturnItUnchanged()
        {
            var active = Account();
            _users.GetByLoginIncludingDeletedAsync("kwojcik", Arg.Any<CancellationToken>()).Returns(active);

            var result = await _handler.HandleAsync(_adminId, "kwojcik");

            result.Value.Id.ShouldBe(active.Id);
            await _users.DidNotReceiveWithAnyArgs().TryRestoreAsync(default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var result = await _handler.HandleAsync(_adminId, "nieznany");

            result.Error.Code.ShouldBe("Users.NotFound");
        }

        private static User Account(Guid? id = null, DateTimeOffset? deletedAt = null)
        {
            return new User
            {
                Id = id ?? Guid.CreateVersion7(),
                Login = "kwojcik",
                FirstName = "Katarzyna",
                LastName = "Wójcik",
                Role = Role.Student,
                CreatedAt = DateTimeOffset.UtcNow,
                IsDeleted = deletedAt is not null,
                DeletedAt = deletedAt
            };
        }
    }
}
