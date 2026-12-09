using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.List
{
    /// <summary>
    /// The calling teacher's active groups, or only the archived ones (FR-06); groups of other teachers are never
    /// listed.
    /// </summary>
    public sealed class ListGroupsHandler
    {
        private readonly IGroupRepository _groupRepository;
        private readonly ICourseRepository _courseRepository;

        public ListGroupsHandler(IGroupRepository groupRepository, ICourseRepository courseRepository)
        {
            _groupRepository = groupRepository;
            _courseRepository = courseRepository;
        }

        public async Task<Result<IReadOnlyList<GroupSummaryResponse>>> HandleAsync(
            Guid teacherId,
            bool archived,
            CancellationToken cancellationToken = default)
        {
            var groups = await _groupRepository.GetByTeacherAsync(teacherId, archived, cancellationToken);
            var courses = await _courseRepository.GetBannersAsync(
                groups.Select(item => item.Group.Id).ToList(),
                cancellationToken);

            return Result<IReadOnlyList<GroupSummaryResponse>>.Success(groups
                .Select(item => item.Group.ToGroupSummaryResponse(
                    item.StudentCount,
                    courses.GetValueOrDefault(item.Group.Id)))
                .ToList());
        }
    }
}
