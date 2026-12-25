using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    /// <summary>
    /// Whether a note may belong to a course and an activity: the group must be the caller's, and the activity in its
    /// course and visible to them, so a student cannot use a note to find out about a hidden activity.
    /// </summary>
    public sealed class NoteTargetCheck
    {
        private readonly ICourseRepository _courseRepository;

        public NoteTargetCheck(ICourseRepository courseRepository)
        {
            _courseRepository = courseRepository;
        }

        /// <param name="caller">The note's owner.</param>
        /// <param name="groupNames">The caller's groups.</param>
        /// <param name="groupId">The course, or null.</param>
        /// <param name="activityId">The activity, or null.</param>
        /// <param name="cancellationToken">Cancels the query.</param>
        /// <returns>Null when the note may belong there.</returns>
        public async Task<Error?> FindErrorAsync(
            KokpitCaller caller,
            IReadOnlyDictionary<Guid, string> groupNames,
            Guid? groupId,
            Guid? activityId,
            CancellationToken cancellationToken = default)
        {
            if (groupId is null)
            {
                return activityId is null
                    ? null
                    : Error.InvalidField("ActivityId", "An activity needs its group.");
            }

            if (!groupNames.ContainsKey(groupId.Value))
            {
                return Error.InvalidField("GroupId", "The caller has no such group.");
            }

            if (activityId is null)
            {
                return null;
            }

            var activity = await _courseRepository.GetActivityAsync(groupId.Value, activityId.Value, cancellationToken);

            return activity is null || (activity.Hidden && caller.Role != Role.Teacher)
                ? Error.InvalidField("ActivityId", "The group's course has no such activity.")
                : null;
        }
    }
}
