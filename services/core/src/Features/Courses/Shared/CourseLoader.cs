using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>
    /// Builds the course and its activities as the caller may see them, with the per-caller fields of assignments and
    /// quizzes: a student's own result, or the teacher's counts of the group's work.
    /// </summary>
    public sealed class CourseLoader
    {
        private readonly ICourseRepository _courseRepository;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IQuizRepository _quizRepository;

        public CourseLoader(
            ICourseRepository courseRepository,
            IAssignmentRepository assignmentRepository,
            IQuizRepository quizRepository)
        {
            _courseRepository = courseRepository;
            _assignmentRepository = assignmentRepository;
            _quizRepository = quizRepository;
        }

        public async Task<CourseResponse> LoadAsync(CourseReader reader, CancellationToken cancellationToken = default)
        {
            var group = reader.Group;
            var details = await _courseRepository.GetDetailsAsync(group.Id, cancellationToken);
            var sections = await _courseRepository.GetSectionsAsync(group.Id, cancellationToken);
            var activities = await _courseRepository.GetActivitiesAsync(group.Id, cancellationToken);
            var announcements = await _courseRepository.GetAnnouncementsAsync(group.Id, cancellationToken);
            var teacherName = await _courseRepository.GetDisplayNameAsync(group.TeacherId, cancellationToken);

            // A student never receives a hidden activity, not even its title.
            var visible = reader.IsOwner ? activities : activities.Where(activity => !activity.Hidden).ToList();
            var bySection = (await MapAsync(reader, visible, cancellationToken)).ToLookup(activity => activity.SectionId);

            return new CourseResponse(
                group.Id,
                group.Name,
                teacherName,
                details?.About ?? string.Empty,
                details?.Code ?? string.Empty,
                details?.StartsOn,
                details?.EndsOn,
                (details?.Breaks ?? [])
                    .Select(item => new CourseBreakResponse(item.StartsOn, item.EndsOn, item.Label))
                    .ToList(),
                details.ToBannerResponse(),
                sections.Select(section => section.ToResponse(bySection[section.Id])).ToList(),
                announcements.Select(item => item.ToResponse()).ToList(),
                CanEdit: reader.IsOwner && group.ArchivedAt is null);
        }

        /// <summary>The teacher's view of the group's sections with all their activities.</summary>
        public async Task<IReadOnlyList<CourseSectionResponse>> LoadSectionsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            var sections = await _courseRepository.GetSectionsAsync(groupId, cancellationToken);
            var activities = await _courseRepository.GetActivitiesAsync(groupId, cancellationToken);
            var bySection = (await MapForOwnerAsync(groupId, activities, cancellationToken))
                .ToLookup(activity => activity.SectionId);

            return sections.Select(section => section.ToResponse(bySection[section.Id])).ToList();
        }

        /// <summary>The teacher's view of one section with all its activities.</summary>
        public async Task<CourseSectionResponse> LoadSectionAsync(
            CourseSection section,
            CancellationToken cancellationToken = default)
        {
            var activities = await _courseRepository.GetSectionActivitiesAsync(section.Id, cancellationToken);

            return section.ToResponse(await MapForOwnerAsync(section.GroupId, activities, cancellationToken));
        }

        /// <summary>The teacher's view of one activity.</summary>
        public async Task<CourseActivityResponse> LoadActivityAsync(
            Guid groupId,
            CourseActivity activity,
            CancellationToken cancellationToken = default)
        {
            return (await MapForOwnerAsync(groupId, [activity], cancellationToken))[0];
        }

        /// <summary>The teacher's view of the given activities, in their order.</summary>
        public Task<IReadOnlyList<CourseActivityResponse>> MapForOwnerAsync(
            Guid groupId,
            IReadOnlyList<CourseActivity> activities,
            CancellationToken cancellationToken = default)
        {
            return MapAsync(groupId, callerId: Guid.Empty, isOwner: true, activities, cancellationToken);
        }

        private Task<IReadOnlyList<CourseActivityResponse>> MapAsync(
            CourseReader reader,
            IReadOnlyList<CourseActivity> activities,
            CancellationToken cancellationToken)
        {
            return MapAsync(reader.Group.Id, reader.CallerId, reader.IsOwner, activities, cancellationToken);
        }

        private async Task<IReadOnlyList<CourseActivityResponse>> MapAsync(
            Guid groupId,
            Guid callerId,
            bool isOwner,
            IReadOnlyList<CourseActivity> activities,
            CancellationToken cancellationToken)
        {
            var assignmentIds = IdsOf(activities, ActivityKinds.Assignment);
            var quizIds = IdsOf(activities, ActivityKinds.Quiz);

            if (assignmentIds.Count == 0 && quizIds.Count == 0)
            {
                return activities.Select(activity => activity.ToResponse()).ToList();
            }

            if (isOwner)
            {
                var tallies = await _assignmentRepository.GetTalliesAsync(groupId, assignmentIds, cancellationToken);
                var submitted = await _quizRepository.CountStudentsWhoSubmittedAsync(groupId, quizIds, cancellationToken);

                return activities
                    .Select(activity => activity.Kind switch
                    {
                        ActivityKinds.Assignment => activity.ToResponse(submissionCounts: CountsOf(tallies, activity.Id)),
                        ActivityKinds.Quiz => activity.ToResponse(submissionCounts: new SubmissionCountsResponse(
                            tallies.Students,
                            submitted.GetValueOrDefault(activity.Id),
                            submitted.GetValueOrDefault(activity.Id))),
                        _ => activity.ToResponse()
                    })
                    .ToList();
            }

            var work = await _assignmentRepository.GetByStudentAsync(callerId, assignmentIds, cancellationToken);
            var attempts = (await _quizRepository.GetAttemptsOfStudentAsync(callerId, quizIds, cancellationToken))
                .ToLookup(attempt => attempt.ActivityId);

            return activities
                .Select(activity => activity.Kind switch
                {
                    ActivityKinds.Assignment => activity.ToResponse(
                        myResult: ResultOf(activity, work.GetValueOrDefault(activity.Id))),
                    ActivityKinds.Quiz => activity.ToResponse(myResult: ResultOf(activity.Quiz!, attempts[activity.Id])),
                    _ => activity.ToResponse()
                })
                .ToList();
        }

        private static List<Guid> IdsOf(IEnumerable<CourseActivity> activities, string kind)
        {
            return activities.Where(activity => activity.Kind == kind).Select(activity => activity.Id).ToList();
        }

        private static SubmissionCountsResponse CountsOf(SubmissionTallies tallies, Guid activityId)
        {
            var tally = tallies.ByActivity.GetValueOrDefault(activityId);

            return new SubmissionCountsResponse(tallies.Students, tally?.Submitted ?? 0, tally?.Graded ?? 0);
        }

        private static ActivityResultResponse ResultOf(CourseActivity activity, AssignmentSubmission? submission)
        {
            return new ActivityResultResponse(
                SubmissionStatuses.Of(submission, activity.DueAt),
                submission?.Points,
                submission?.GradedAt);
        }

        private static ActivityResultResponse ResultOf(Quiz quiz, IEnumerable<QuizAttempt> attempts)
        {
            var ended = attempts.Where(attempt => !attempt.IsRunning).ToList();

            return ended.Count == 0
                ? new ActivityResultResponse(SubmissionStatuses.None, Points: null, GradedAt: null)
                : new ActivityResultResponse(
                    SubmissionStatuses.Graded,
                    QuizScoring.Score(quiz.Grading, ended),
                    ended.Max(attempt => attempt.SubmittedAt));
        }
    }
}
