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
            _groups.ArchiveAsync(default, default, default!).ReturnsForAnyArgs(true);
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

            await _groups.Received(1).ArchiveAsync(
                _group.Id,
                _timeProvider.GetUtcNow(),
                Arg.Any<AuditEvent>(),
                Arg.Any<CancellationToken>());
            result.Value.ArchivedAt.ShouldBe(_timeProvider.GetUtcNow());
            result.Value.Students.ShouldBe([new GroupStudentResponse(student.Id, "kwojcik", "Katarzyna Wójcik", addedAt)]);
        }

        [Fact]
        public async Task HandleAsync_ShouldRecordTheArchiveWithTheTeacherAndTheGroupName()
        {
            AuditEvent? recorded = null;
            _groups.ArchiveAsync(
                    Arg.Any<Guid>(),
                    Arg.Any<DateTimeOffset>(),
                    Arg.Do<AuditEvent>(auditEvent => recorded = auditEvent),
                    Arg.Any<CancellationToken>())
                .Returns(true);
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([]);

            await _handler.HandleAsync(_group.Id, _teacherId);

            recorded.ShouldNotBeNull();
            recorded.Type.ShouldBe(AuditEventTypes.GroupArchived);
            recorded.At.ShouldBe(_timeProvider.GetUtcNow());
            recorded.ActorId.ShouldBe(_teacherId);
            recorded.TargetType.ShouldBe(AuditTargetTypes.Group);
            recorded.TargetId.ShouldBe(_group.Id.ToString());
            recorded.TargetLabel.ShouldBe("Algorytmy");
            recorded.Details.ShouldBe("{}");
        }

        [Fact]
        public async Task HandleAsync_WhenAConcurrentRequestArchivedItFirst_ShouldReturnTheTimeThatWasKept()
        {
            var keptTime = _timeProvider.GetUtcNow().AddSeconds(-1);
            var archivedMeanwhile = new Group
            {
                Id = _group.Id,
                Name = _group.Name,
                TeacherId = _teacherId,
                CreatedAt = _group.CreatedAt,
                ArchivedAt = keptTime
            };
            _groups.GetOwnedAsync(_group.Id, _teacherId, Arg.Any<CancellationToken>()).Returns(_group, archivedMeanwhile);
            _groups.ArchiveAsync(default, default, default!).ReturnsForAnyArgs(false);
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([]);

            var result = await _handler.HandleAsync(_group.Id, _teacherId);

            result.Value.ArchivedAt.ShouldBe(keptTime);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsAlreadyArchived_ShouldKeepTheFirstTimeAndWriteNothing()
        {
            var firstTime = _timeProvider.GetUtcNow().AddDays(-3);
            _group.ArchivedAt = firstTime;
            _groups.GetStudentsAsync(_group.Id, Arg.Any<CancellationToken>()).Returns([]);

            var result = await _handler.HandleAsync(_group.Id, _teacherId);

            result.Value.ArchivedAt.ShouldBe(firstTime);
            await _groups.DidNotReceiveWithAnyArgs().ArchiveAsync(default, default, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenGroupIsNotTheCallers_ShouldReturnNotFoundAndArchiveNothing()
        {
            var result = await _handler.HandleAsync(Guid.CreateVersion7(), _teacherId);

            result.Error.Code.ShouldBe("Groups.NotFound");
            await _groups.DidNotReceiveWithAnyArgs().ArchiveAsync(default, default, default!);
        }
    }
}
