using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.ListMine
{
    /// <summary>
    /// The groups the calling student is a member of (student views); other groups are never listed. Archived groups
    /// stay in the list with <c>archivedAt</c> set, so the student can still read their history there.
    /// </summary>
    public sealed class ListMyGroupsHandler
    {
        private readonly IGroupRepository _groupRepository;
        private readonly ICourseRepository _courseRepository;

        public ListMyGroupsHandler(IGroupRepository groupRepository, ICourseRepository courseRepository)
        {
            _groupRepository = groupRepository;
            _courseRepository = courseRepository;
        }

        public async Task<Result<IReadOnlyList<MyGroupResponse>>> HandleAsync(
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            var groups = await _groupRepository.GetByStudentAsync(studentId, cancellationToken);
            var courses = await _courseRepository.GetBannersAsync(
                groups.Select(item => item.Group.Id).ToList(),
                cancellationToken);

            return Result<IReadOnlyList<MyGroupResponse>>.Success(groups
                .Select(item => new MyGroupResponse(
                    item.Group.Id,
                    item.Group.Name,
                    item.Teacher.DisplayName,
                    item.JoinedAt,
                    item.Group.ArchivedAt,
                    courses.GetValueOrDefault(item.Group.Id).ToBannerResponse()))
                .ToList());
        }
    }
}
