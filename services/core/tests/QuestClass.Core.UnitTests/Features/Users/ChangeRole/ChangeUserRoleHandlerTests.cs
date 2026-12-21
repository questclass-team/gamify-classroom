using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Users.ChangeRole;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Users.ChangeRole
{
    public sealed class ChangeUserRoleHandlerTests
    {
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly ChangeUserRoleHandler _handler;
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 12, 21, 10, 0, 0, TimeSpan.Zero));
        private readonly Guid _adminId = Guid.CreateVersion7();

        public ChangeUserRoleHandlerTests()
        {
            _handler = new ChangeUserRoleHandler(
                _users,
                _groups,
                _timeProvider,
                NullLogger<ChangeUserRoleHandler>.Instance);
        }

        [Fact]
        public async Task HandleAsync_WhenStudentIsInNoActiveGroup_ShouldGrantTheTeacherRole()
        {
            var student = AddAccount("kwojcik", Role.Student);

            var result = await ChangeAsync("kwojcik", "teacher");

            result.Value.ShouldBe(new UserAccountResponse(student.Id, "kwojcik", "Imported Name", "teacher"));
            await _users.Received(1).SetRoleAsync(
                student.Id,
                Role.Teacher,
                Arg.Any<AuditEvent>(),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenTheRoleChanges_ShouldRecordWhoChangedWhatAndWhen()
        {
            var student = AddAccount("kwojcik", Role.Student);
            AuditEvent? recorded = null;
            await _users.SetRoleAsync(
                Arg.Any<Guid>(),
                Arg.Any<Role>(),
                Arg.Do<AuditEvent>(auditEvent => recorded = auditEvent),
                Arg.Any<CancellationToken>());

            await ChangeAsync("kwojcik", "teacher");

            recorded.ShouldNotBeNull();
            recorded.Type.ShouldBe(AuditEventTypes.RoleChanged);
            recorded.At.ShouldBe(_timeProvider.GetUtcNow());
            recorded.ActorId.ShouldBe(_adminId);
            recorded.TargetType.ShouldBe(AuditTargetTypes.User);
            recorded.TargetId.ShouldBe(student.Id.ToString());
            recorded.TargetLabel.ShouldBe("Imported Name (kwojcik)");
            recorded.Details.ShouldBe("""{"from":"student","to":"teacher"}""");
        }

        [Fact]
        public async Task HandleAsync_WhenTeacherHasNoActiveGroups_ShouldTakeTheTeacherRoleAway()
        {
            var teacher = AddAccount("jkowalski", Role.Teacher);

            var result = await ChangeAsync("jkowalski", "Student");

            result.Value.Role.ShouldBe("student");
            await _users.Received(1).SetRoleAsync(
                teacher.Id,
                Role.Student,
                Arg.Any<AuditEvent>(),
                Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenTeacherStillHasActiveGroups_ShouldReturnConflictWithTheReason()
        {
            var teacher = AddAccount("jkowalski", Role.Teacher);
            _groups.CountActiveByTeacherAsync(teacher.Id, Arg.Any<CancellationToken>()).Returns(2);

            var result = await ChangeAsync("jkowalski", "student");

            result.Error.Code.ShouldBe("Users.TeacherHasActiveGroups");
            result.Error.Type.ShouldBe(ErrorType.Conflict);
            result.Error.Message.ShouldBe(
                "The teacher still has 2 active group(s). Archive them before taking the teacher role away.");
            await _users.DidNotReceiveWithAnyArgs().SetRoleAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenStudentIsStillInAnActiveGroup_ShouldReturnConflictWithTheReason()
        {
            var student = AddAccount("kwojcik", Role.Student);
            _groups.CountActiveMembershipsAsync(student.Id, Arg.Any<CancellationToken>()).Returns(1);

            var result = await ChangeAsync("kwojcik", "teacher");

            result.Error.Code.ShouldBe("Users.StudentInActiveGroups");
            result.Error.Message.ShouldStartWith("The student is still a member of 1 active group(s).");
            await _users.DidNotReceiveWithAnyArgs().SetRoleAsync(default, default, default!);
        }

        [Theory]
        [InlineData("teacher")]
        [InlineData("student")]
        public async Task HandleAsync_WhenAccountIsAnAdmin_ShouldReturnConflictAndKeepTheRole(string role)
        {
            AddAccount("admin", Role.Admin);

            var result = await ChangeAsync("admin", role);

            result.Error.Code.ShouldBe("Users.AdminRoleLocked");
            await _users.DidNotReceiveWithAnyArgs().SetRoleAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenRoleIsAlreadyTheRequestedOne_ShouldWriteNothing()
        {
            var teacher = AddAccount("jkowalski", Role.Teacher);
            _groups.CountActiveByTeacherAsync(teacher.Id, Arg.Any<CancellationToken>()).Returns(3);

            var result = await ChangeAsync("jkowalski", "teacher");

            result.Value.Role.ShouldBe("teacher");
            await _users.DidNotReceiveWithAnyArgs().SetRoleAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenNoAccountHasTheLogin_ShouldReturnNotFound()
        {
            var result = await ChangeAsync("nieznany", "teacher");

            result.Error.Code.ShouldBe("Users.NotFound");
            result.Error.Type.ShouldBe(ErrorType.NotFound);
        }

        private User AddAccount(string login, Role role)
        {
            var user = new User
            {
                Login = login,
                FirstName = "Imported",
                LastName = "Name",
                Role = role,
                CreatedAt = DateTimeOffset.UtcNow
            };
            _users.GetByLoginAsync(login, Arg.Any<CancellationToken>()).Returns(user);

            return user;
        }

        private Task<Result<UserAccountResponse>> ChangeAsync(string login, string role)
        {
            return _handler.HandleAsync(_adminId, login, new ChangeUserRoleRequest(role));
        }
    }
}
