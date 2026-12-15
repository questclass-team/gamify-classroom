using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>
    /// Who may read and who may change a group's course (NFR-02). The teacher of the group (the owner) reads and
    /// changes it; a student in the group (a member) only reads. Anyone else gets 404, so nobody learns that a group
    /// exists, and a change to an archived group gets 409 (SCRUM-68). Roles themselves are checked by the endpoints'
    /// policies: an admin gets 403 everywhere, a student 403 on the endpoints that change the course.
    /// </summary>
    public sealed class CourseAccess
    {
        private readonly IGroupRepository _groupRepository;

        public CourseAccess(IGroupRepository groupRepository)
        {
            _groupRepository = groupRepository;
        }

        /// <param name="groupId">The group.</param>
        /// <param name="callerId">The calling user.</param>
        /// <param name="callerRole">Teacher or student; any other role sees no course.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        public async Task<Result<CourseReader>> ForReadingAsync(
            Guid groupId,
            Guid callerId,
            Role callerRole,
            CancellationToken cancellationToken = default)
        {
            var group = callerRole switch
            {
                Role.Teacher => await _groupRepository.GetOwnedAsync(groupId, callerId, cancellationToken),
                Role.Student => await _groupRepository.GetForMemberAsync(groupId, callerId, cancellationToken),
                _ => null
            };

            return group is null
                ? Result<CourseReader>.Failure(GroupErrors.RosterNotFound())
                : Result<CourseReader>.Success(new CourseReader(group, callerId, IsOwner: callerRole == Role.Teacher));
        }

        /// <summary>The group when <paramref name="teacherId"/> owns it and it is not archived.</summary>
        public async Task<Result<Group>> ForChangingAsync(
            Guid groupId,
            Guid teacherId,
            CancellationToken cancellationToken = default)
        {
            var group = await _groupRepository.GetOwnedAsync(groupId, teacherId, cancellationToken);

            if (group is null)
            {
                return Result<Group>.Failure(GroupErrors.NotFound());
            }

            return group.ArchivedAt is null
                ? Result<Group>.Success(group)
                : Result<Group>.Failure(GroupErrors.Archived());
        }
    }

    /// <param name="Group">The group of the course.</param>
    /// <param name="CallerId">The calling user.</param>
    /// <param name="IsOwner">True for its teacher, false for a student in it.</param>
    public sealed record CourseReader(Group Group, Guid CallerId, bool IsOwner);
}
