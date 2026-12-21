using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.DeleteAccount;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Users.DeleteAccount
{
    public sealed class DeleteAccountHandlerTests
    {
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 12, 21, 10, 0, 0, TimeSpan.Zero));
        private readonly DeleteAccountHandler _handler;
        private readonly Guid _adminId = Guid.CreateVersion7();

        public DeleteAccountHandlerTests()
        {
            _handler = new DeleteAccountHandler(_users, _groups, _timeProvider, NullLogger<DeleteAccountHandler>.Instance);
            _users.TrySoftDeleteAsync(default, default, default!).ReturnsForAnyArgs(true);
        }

        [Fact]
        public async Task HandleAsync_ShouldSoftDeleteTheAccountAndRecordIt()
        {
            var student = AddAccount("kwojcik", Role.Student);
            AuditEvent? recorded = null;
            await _users.TrySoftDeleteAsync(
                Arg.Any<Guid>(),
                Arg.Any<DateTimeOffset>(),
                Arg.Do<AuditEvent>(auditEvent => recorded = auditEvent),
                Arg.Any<CancellationToken>());

            var result = await _handler.HandleAsync(_adminId, "kwojcik");

            result.IsSuccess.ShouldBeTrue();
            await _users.Received(1).TrySoftDeleteAsync(
                student.Id,
                _timeProvider.GetUtcNow(),
                Arg.Any<AuditEvent>(),
                Arg.Any<CancellationToken>());
            recorded.ShouldNotBeNull();
            recorded.Type.ShouldBe(AuditEventTypes.AccountDeleted);
            recorded.ActorId.ShouldBe(_adminId);
            recorded.TargetId.ShouldBe(student.Id.ToString());
            recorded.TargetLabel.ShouldBe("Katarzyna Wójcik (kwojcik)");
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountIsAlreadyDeleted_ShouldSucceedAndChangeNothing()
        {
            var student = AddAccount("kwojcik", Role.Student);
            student.IsDeleted = true;

            var result = await _handler.HandleAsync(_adminId, "kwojcik");

            result.IsSuccess.ShouldBeTrue();
            await _users.DidNotReceiveWithAnyArgs().TrySoftDeleteAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountIsAnAdmin_ShouldReturnConflict()
        {
            AddAccount("admin", Role.Admin);

            var result = await _handler.HandleAsync(_adminId, "admin");

            result.Error.Type.ShouldBe(ErrorType.Conflict);
            result.Error.Code.ShouldBe("Users.AdminRoleLocked");
            result.Error.Message.ShouldBe("Administrator accounts cannot be deleted.");
            await _users.DidNotReceiveWithAnyArgs().TrySoftDeleteAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenTheTeacherStillLeadsActiveGroups_ShouldReturnConflictWithTheirNumber()
        {
            var teacher = AddAccount("jkowalski", Role.Teacher);
            _groups.CountActiveByTeacherAsync(teacher.Id, Arg.Any<CancellationToken>()).Returns(2);

            var result = await _handler.HandleAsync(_adminId, "jkowalski");

            result.Error.Code.ShouldBe("Users.TeacherHasActiveGroups");
            result.Error.Message.ShouldBe(
                "The teacher still has 2 active group(s). Archive them before deleting the account.");
            await _users.DidNotReceiveWithAnyArgs().TrySoftDeleteAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var result = await _handler.HandleAsync(_adminId, "nieznany");

            result.Error.Type.ShouldBe(ErrorType.NotFound);
            result.Error.Code.ShouldBe("Users.NotFound");
        }

        private User AddAccount(string login, Role role)
        {
            var user = new User
            {
                Login = login,
                FirstName = "Katarzyna",
                LastName = "Wójcik",
                Role = role,
                CreatedAt = DateTimeOffset.UtcNow
            };
            _users.GetByLoginIncludingDeletedAsync(login, Arg.Any<CancellationToken>()).Returns(user);

            return user;
        }
    }
}
