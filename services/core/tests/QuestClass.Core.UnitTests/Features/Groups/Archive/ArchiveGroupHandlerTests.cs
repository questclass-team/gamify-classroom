using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Archive;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.Archive
{
    public sealed class ArchiveGroupHandlerTests
    {
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2027, 2, 1, 12, 0, 0, TimeSpan.Zero));
        private readonly ArchiveGroupHandler _handler;
        private readonly Guid _teacherId = Guid.CreateVersion7();
        private readonly Group _group;

        public ArchiveGroupHandlerTests()
        {
            _handler = new ArchiveGroupHandler(_groups, _timeProvider, NullLogger<ArchiveGroupHandler>.Instance);
            _group = new Group { Name = "Algorytmy", TeacherId = _teacherId, CreatedAt = DateTimeOffset.UtcNow };

            _groups.GetOwnedAsync(_group.Id, _teacherId, Arg.Any<CancellationToken>()).Returns(_group);
        }

        [Fact]
        public async Task HandleAsync_ShouldArchiveNowAndReturnTheGroupWithItsStudents()
        {
            var student = new User
            {
                Login = "kwojcik",
                FirstName = "Katarzyna",
                LastName = "Wójcik",
                Role = Role.Student,
                CreatedAt = DateTimeOffset.UtcNow
            };
            var addedAt = new DateTimeOffset(2026, 11, 18, 10, 0, 0, TimeSpan.Zero);
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([new GroupStudent(student, addedAt)]);

            var result = await _handler.HandleAsync(_group.Id, _teacherId);

            await _groups.Received(1).ArchiveAsync(_group.Id, _timeProvider.GetUtcNow(), Arg.Any<CancellationToken>());
            result.Value.ArchivedAt.ShouldBe(_timeProvider.GetUtcNow());
            result.Value.Students.ShouldBe([new GroupStudentResponse(student.Id, "kwojcik", "Katarzyna Wójcik", addedAt)]);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsAlreadyArchived_ShouldKeepTheFirstTimeAndWriteNothing()
        {
            var firstTime = _timeProvider.GetUtcNow().AddDays(-3);
            _group.ArchivedAt = firstTime;
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([]);

            var result = await _handler.HandleAsync(_group.Id, _teacherId);

            result.Value.ArchivedAt.ShouldBe(firstTime);
            await _groups.DidNotReceiveWithAnyArgs().ArchiveAsync(default, default);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsNotTheCallers_ShouldReturnNotFoundAndArchiveNothing()
        {
            var result = await _handler.HandleAsync(Guid.CreateVersion7(), _teacherId);

            result.Error.Code.ShouldBe("Groups.NotFound");
            await _groups.DidNotReceiveWithAnyArgs().ArchiveAsync(default, default);
        }
    }
}
