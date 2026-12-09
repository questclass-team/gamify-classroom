using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Create;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.Create
{
    public sealed class CreateGroupHandlerTests
    {
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 11, 18, 9, 0, 0, TimeSpan.Zero));
        private readonly CreateGroupHandler _handler;
        private readonly User _teacher = NewUser(Role.Teacher);

        public CreateGroupHandlerTests()
        {
            _handler = new CreateGroupHandler(_groups, _users, _timeProvider, NullLogger<CreateGroupHandler>.Instance);
            _users.GetByIdAsync(_teacher.Id, Arg.Any<CancellationToken>()).Returns(_teacher);
        }

        [Fact]
        public async Task HandleAsync_ShouldSaveTrimmedGroupOwnedByTheTeacher()
        {
            Group? saved = null;
            await _groups.AddAsync(Arg.Do<Group>(group => saved = group), Arg.Any<CancellationToken>());

            var result = await _handler.HandleAsync(_teacher.Id, new CreateGroupRequest("  Bazy danych – grupa 2 "));

            saved.ShouldNotBeNull();
            saved.Name.ShouldBe("Bazy danych – grupa 2");
            saved.TeacherId.ShouldBe(_teacher.Id);
            saved.CreatedAt.ShouldBe(_timeProvider.GetUtcNow());
            result.Value.ShouldBe(new GroupSummaryResponse(saved.Id, "Bazy danych – grupa 2", 0, _timeProvider.GetUtcNow(), null, Banner: null));
        }

        [Theory]
        [InlineData(Role.Student)]
        [InlineData(Role.Admin)]
        public async Task HandleAsync_WhenTheAccountIsNoLongerATeacher_ShouldReturnForbiddenAndCreateNothing(Role role)
        {
            var formerTeacher = NewUser(role);
            _users.GetByIdAsync(formerTeacher.Id, Arg.Any<CancellationToken>()).Returns(formerTeacher);

            var result = await _handler.HandleAsync(formerTeacher.Id, new CreateGroupRequest("Algorytmy"));

            result.Error.Code.ShouldBe("Groups.TeacherOnly");
            result.Error.Type.ShouldBe(ErrorType.Forbidden);
            await _groups.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        [Fact]
        public async Task HandleAsync_WhenTheAccountNoLongerExists_ShouldReturnUnauthorizedAndCreateNothing()
        {
            var result = await _handler.HandleAsync(Guid.CreateVersion7(), new CreateGroupRequest("Algorytmy"));

            result.Error.Code.ShouldBe("Auth.SessionUserNotFound");
            await _groups.DidNotReceiveWithAnyArgs().AddAsync(default!);
        }

        private static User NewUser(Role role)
        {
            return new User
            {
                Login = "jkowalski",
                FirstName = "Jan",
                LastName = "Kowalski",
                Role = role,
                CreatedAt = DateTimeOffset.UtcNow
            };
        }
    }
}
