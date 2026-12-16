using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Groups.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>
    /// Who reaches a quiz (NFR-02), on top of <see cref="CourseAccess"/>: the group's teacher (the owner) edits it and
    /// sees everyone's attempts; a student in the group (a member) takes it and sees only their own, and never a hidden
    /// one. Another kind of activity is not found. Changes in an archived group get 409 (SCRUM-68).
    /// </summary>
    /// <remarks>
    /// Attempts whose time ran out are closed on the way (<see cref="QuizAttemptCloser"/>), so every endpoint sees the
    /// quiz as it is now.
    /// </remarks>
    public sealed class QuizAccess
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly QuizAttemptCloser _attemptCloser;

        public QuizAccess(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            QuizAttemptCloser attemptCloser)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _attemptCloser = attemptCloser;
        }

        /// <summary>The group's teacher reading the quiz with its answer key and everyone's attempts.</summary>
        public async Task<Result<QuizTarget>> ForOwnerAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var reader = await _courseAccess.ForReadingAsync(groupId, teacherId, Role.Teacher, cancellationToken);

            return reader.IsFailure
                ? Result<QuizTarget>.Failure(reader.Error)
                : await FindAsync(reader.Value.Group, activityId, studentId: null, cancellationToken);
        }

        /// <summary>The teacher of an active group changing the quiz.</summary>
        public async Task<Result<QuizTarget>> ForEditingAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var group = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            return group.IsFailure
                ? Result<QuizTarget>.Failure(group.Error)
                : await FindAsync(group.Value, activityId, studentId: null, cancellationToken);
        }

        /// <summary>
        /// A student reading their own attempts. The address names only the quiz, so whatever keeps them from it looks
        /// the same: there is no such activity.
        /// </summary>
        public async Task<Result<QuizTarget>> ForMemberAsync(
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            if (await _courseRepository.GetGroupIdOfActivityAsync(activityId, cancellationToken) is not { } groupId)
            {
                return Result<QuizTarget>.Failure(CourseErrors.ActivityNotFound());
            }

            var reader = await _courseAccess.ForReadingAsync(groupId, studentId, Role.Student, cancellationToken);

            return reader.IsFailure
                ? Result<QuizTarget>.Failure(CourseErrors.ActivityNotFound())
                : await FindAsync(reader.Value.Group, activityId, studentId, cancellationToken);
        }

        /// <summary>A student in an active group starting, answering or submitting an attempt.</summary>
        public async Task<Result<QuizTarget>> ForTakingAsync(
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await ForMemberAsync(studentId, activityId, cancellationToken);

            return target.IsSuccess && target.Value.Group.ArchivedAt is not null
                ? Result<QuizTarget>.Failure(GroupErrors.Archived())
                : target;
        }

        /// <param name="group">A group the caller may read.</param>
        /// <param name="activityId">The quiz.</param>
        /// <param name="studentId">The calling student, or null for the teacher.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        private async Task<Result<QuizTarget>> FindAsync(
            Group group,
            Guid activityId,
            Guid? studentId,
            CancellationToken cancellationToken)
        {
            var activity = await _courseRepository.GetActivityAsync(group.Id, activityId, cancellationToken);

            if (activity is not { Kind: ActivityKinds.Quiz } || (activity.Hidden && studentId is not null))
            {
                return Result<QuizTarget>.Failure(CourseErrors.ActivityNotFound());
            }

            await _attemptCloser.CloseOverdueAsync([activityId], studentId, cancellationToken);

            return Result<QuizTarget>.Success(new QuizTarget(group, activity));
        }
    }

    /// <param name="Group">The group of the course.</param>
    /// <param name="Activity">The quiz's activity.</param>
    public sealed record QuizTarget(Group Group, CourseActivity Activity);
}
