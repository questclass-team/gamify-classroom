using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.Shared
{
    /// <summary>
    /// Who reaches an assignment (NFR-02), on top of <see cref="CourseAccess"/>: the group's teacher (the owner) sees and
    /// grades everyone's work; a student in the group (a member) only their own, and never on a hidden assignment.
    /// Another kind of activity is not found. Changes to an archived group get 409 (SCRUM-68).
    /// </summary>
    public sealed class AssignmentAccess
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;

        public AssignmentAccess(CourseAccess courseAccess, ICourseRepository courseRepository)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
        }

        /// <summary>A student in the group reading their own work.</summary>
        public Task<Result<AssignmentTarget>> ForMemberAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            return FindAsync(groupId, studentId, Role.Student, activityId, cancellationToken);
        }

        /// <summary>A student in an active group handing in or withdrawing their work.</summary>
        public async Task<Result<AssignmentTarget>> ForHandingInAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await ForMemberAsync(groupId, studentId, activityId, cancellationToken);

            return target.IsSuccess && target.Value.Group.ArchivedAt is not null
                ? Result<AssignmentTarget>.Failure(GroupErrors.Archived())
                : target;
        }

        /// <summary>The group's teacher reading everyone's work.</summary>
        public Task<Result<AssignmentTarget>> ForOwnerAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            return FindAsync(groupId, teacherId, Role.Teacher, activityId, cancellationToken);
        }

        /// <summary>The teacher of an active group grading.</summary>
        public async Task<Result<AssignmentTarget>> ForGradingAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var group = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (group.IsFailure)
            {
                return Result<AssignmentTarget>.Failure(group.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            return activity is { Kind: ActivityKinds.Assignment }
                ? Result<AssignmentTarget>.Success(new AssignmentTarget(group.Value, activity))
                : Result<AssignmentTarget>.Failure(CourseErrors.ActivityNotFound());
        }

        private async Task<Result<AssignmentTarget>> FindAsync(
            Guid groupId,
            Guid callerId,
            Role callerRole,
            Guid activityId,
            CancellationToken cancellationToken)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, callerId, callerRole, cancellationToken);

            if (reader.IsFailure)
            {
                return Result<AssignmentTarget>.Failure(reader.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            if (activity is not { Kind: ActivityKinds.Assignment } || (activity.Hidden && !reader.Value.IsOwner))
            {
                return Result<AssignmentTarget>.Failure(CourseErrors.ActivityNotFound());
            }

            return Result<AssignmentTarget>.Success(new AssignmentTarget(reader.Value.Group, activity));
        }
    }

    /// <param name="Group">The group of the course.</param>
    /// <param name="Activity">The assignment.</param>
    public sealed record AssignmentTarget(Group Group, CourseActivity Activity);
}
