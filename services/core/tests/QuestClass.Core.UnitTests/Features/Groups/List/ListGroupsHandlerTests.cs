using NSubstitute;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Groups.List;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Groups.List
{
    public sealed class ListGroupsHandlerTests
    {
        private readonly IGroupRepository _groups = Substitute.For<IGroupRepository>();
        private readonly ICourseRepository _courses = Substitute.For<ICourseRepository>();
        private readonly ListGroupsHandler _handler;

        public ListGroupsHandlerTests()
        {
            _courses.GetBannersAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
                .Returns(new Dictionary<Guid, Course>());
            _handler = new ListGroupsHandler(_groups, _courses);
        }

        [Fact]
        public async Task HandleAsync_ShouldReturnTheTeachersActiveGroupsInRepositoryOrderWithStudentCounts()
        {
            var teacherId = Guid.CreateVersion7();
            var algorithms = NewGroup("Algorytmy", teacherId);
            var databases = NewGroup("Bazy danych", teacherId);
            _groups.GetByTeacherAsync(teacherId, false, Arg.Any<CancellationToken>())
                .Returns([new GroupWithStudentCount(algorithms, 12), new GroupWithStudentCount(databases, 0)]);
            var bannerKey = $"banners/{Guid.NewGuid():N}.png";
            _courses.GetBannersAsync(Arg.Any<IReadOnlyCollection<Guid>>(), Arg.Any<CancellationToken>())
                .Returns(new Dictionary<Guid, Course>
                {
                    [algorithms.Id] = new() { GroupId = algorithms.Id, BannerKey = bannerKey, BannerFocusX = 0.2, BannerFocusY = 0.9, UpdatedAt = DateTimeOffset.UtcNow }
                });

            var result = await _handler.HandleAsync(teacherId, archived: false);

            result.Value.ShouldBe([
                new GroupSummaryResponse(
                    algorithms.Id,
                    "Algorytmy",
                    12,
                    algorithms.CreatedAt,
                    null,
                    new CourseBannerResponse($"/api/core/media/{bannerKey}", 0.2, 0.9)),
                new GroupSummaryResponse(databases.Id, "Bazy danych", 0, databases.CreatedAt, null, Banner: null)
            ]);
        }

        [Fact]
        public async Task HandleAsync_WhenArchivedIsRequested_ShouldReturnOnlyArchivedGroupsWithTheirArchiveTime()
        {
            var teacherId = Guid.CreateVersion7();
            var archivedAt = new DateTimeOffset(2027, 2, 1, 12, 0, 0, TimeSpan.Zero);
            var archived = NewGroup("Algorytmy 2026", teacherId, archivedAt);
            _groups.GetByTeacherAsync(teacherId, true, Arg.Any<CancellationToken>())
                .Returns([new GroupWithStudentCount(archived, 30)]);

            var result = await _handler.HandleAsync(teacherId, archived: true);

            result.Value.ShouldBe([new GroupSummaryResponse(archived.Id, "Algorytmy 2026", 30, archived.CreatedAt, archivedAt, Banner: null)]);
            await _groups.DidNotReceive().GetByTeacherAsync(teacherId, false, Arg.Any<CancellationToken>());
        }

        [Fact]
        public async Task HandleAsync_WhenTeacherHasNoGroups_ShouldReturnEmptyList()
        {
            var result = await _handler.HandleAsync(Guid.CreateVersion7(), archived: false);

            result.Value.ShouldBeEmpty();
        }

        private static Group NewGroup(string name, Guid teacherId, DateTimeOffset? archivedAt = null)
        {
            return new Group
            {
                Name = name,
                TeacherId = teacherId,
                CreatedAt = DateTimeOffset.UtcNow,
                ArchivedAt = archivedAt
            };
        }
    }
}
