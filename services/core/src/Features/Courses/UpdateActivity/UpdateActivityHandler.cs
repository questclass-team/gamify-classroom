using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.UpdateActivity
{
    /// <summary>Changes an activity of the teacher's course or moves it to the end of another section.</summary>
    public sealed class UpdateActivityHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly ICourseRepository _courseRepository;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly CourseLoader _courseLoader;
        private readonly TimeProvider _timeProvider;

        public UpdateActivityHandler(
            CourseAccess courseAccess,
            ICourseRepository courseRepository,
            IAssignmentRepository assignmentRepository,
            CourseLoader courseLoader,
            TimeProvider timeProvider)
        {
            _courseAccess = courseAccess;
            _courseRepository = courseRepository;
            _assignmentRepository = assignmentRepository;
            _courseLoader = courseLoader;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="UpdateActivityValidator"/> has already checked the sent values.</remarks>
        public async Task<Result<CourseActivityResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            UpdateActivityRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<CourseActivityResponse>.Failure(access.Error);
            }

            var activity = await _courseRepository.GetActivityAsync(groupId, activityId, cancellationToken);

            if (activity is null)
            {
                return Result<CourseActivityResponse>.Failure(CourseErrors.ActivityNotFound());
            }

            if (request.SectionId.IsSet &&
                await _courseRepository.GetSectionAsync(groupId, request.SectionId.Value!.Value, cancellationToken) is null)
            {
                return Result<CourseActivityResponse>.Failure(CourseErrors.SectionNotFound());
            }

            var kindError = activity.Kind == ActivityKinds.Assignment
                ? await ApplyAssignmentFieldsAsync(activity, request, cancellationToken)
                : ApplyKindFields(activity, request);

            if (kindError is not null)
            {
                return Result<CourseActivityResponse>.Failure(kindError);
            }

            if (request.Title.IsSet)
            {
                activity.Title = CourseText.Clean(request.Title.Value);
            }

            if (request.Summary.IsSet)
            {
                activity.Summary = CourseText.Clean(request.Summary.Value);
            }

            if (request.Hidden.IsSet)
            {
                activity.Hidden = request.Hidden.Value!.Value;
            }

            if (request.SectionId.IsSet && request.SectionId.Value != activity.SectionId)
            {
                await _courseRepository.MoveToEndAsync(activity, request.SectionId.Value!.Value, cancellationToken);
            }

            activity.UpdatedAt = _timeProvider.GetUtcNow();
            await _courseRepository.SaveChangesAsync(cancellationToken);

            return Result<CourseActivityResponse>.Success(
                await _courseLoader.LoadActivityAsync(groupId, activity, cancellationToken));
        }

        private async Task<Error?> ApplyAssignmentFieldsAsync(
            CourseActivity activity,
            UpdateActivityRequest request,
            CancellationToken cancellationToken)
        {
            if (request.DueAt.IsSet && request.DueAt.Value is null)
            {
                return Error.InvalidField("DueAt", AssignmentRules.DueAtRequired);
            }

            if (request.MaxPoints.IsSet && request.MaxPoints.Value is null)
            {
                return Error.InvalidField("MaxPoints", AssignmentRules.MaxPointsMessage);
            }

            if (request.LateAllowed.IsSet && request.LateAllowed.Value is null)
            {
                return Error.InvalidField("LateAllowed", AssignmentRules.LateAllowedRequired);
            }

            if (request.MaxPoints.IsSet)
            {
                var maxPoints = (int)request.MaxPoints.Value!.Value;
                var highest = await _assignmentRepository.GetHighestPointsAsync(activity.Id, cancellationToken);

                if (maxPoints < highest)
                {
                    return Error.InvalidField(
                        "MaxPoints",
                        $"A grade of {highest} points is already given; the maximum cannot be lower.");
                }

                activity.MaxPoints = maxPoints;
            }

            if (request.Body.IsSet)
            {
                activity.Body = CourseText.Clean(request.Body.Value);
            }

            if (request.DueAt.IsSet)
            {
                activity.DueAt = request.DueAt.Value?.ToDatabasePrecision();
            }

            if (request.LateAllowed.IsSet)
            {
                activity.LateAllowed = request.LateAllowed.Value;
            }

            return null;
        }

        /// <summary>Applies the sent fields of the activity's own kind; an error when the result would be invalid.</summary>
        private static Error? ApplyKindFields(CourseActivity activity, UpdateActivityRequest request)
        {
            switch (activity.Kind)
            {
                case ActivityKinds.Page:
                    if (request.Body.IsSet)
                    {
                        activity.Body = CourseText.Clean(request.Body.Value);
                    }

                    return null;

                case ActivityKinds.Link:
                    if (request.Url.IsSet)
                    {
                        if (string.IsNullOrWhiteSpace(request.Url.Value))
                        {
                            return Error.InvalidField("Url", "The link address is required.");
                        }

                        activity.Url = request.Url.Value.Trim();
                    }

                    return null;

                case ActivityKinds.Meeting:
                    return ApplyMeetingFields(activity, request);

                default:
                    return null;
            }
        }

        private static Error? ApplyMeetingFields(CourseActivity activity, UpdateActivityRequest request)
        {
            if (request.StartsAt.IsSet && request.StartsAt.Value is null)
            {
                return Error.InvalidField("StartsAt", "Set when the meeting starts.");
            }

            var startsAt = request.StartsAt.IsSet ? request.StartsAt.Value : activity.StartsAt;
            var endsAt = request.EndsAt.IsSet ? request.EndsAt.Value : activity.EndsAt;

            // Compared with the stored start when only the end is sent, and the other way round.
            if (endsAt is not null && startsAt is not null && endsAt < startsAt)
            {
                return Error.InvalidField("EndsAt", "The meeting cannot end before it starts.");
            }

            activity.StartsAt = startsAt?.ToDatabasePrecision();
            activity.EndsAt = endsAt?.ToDatabasePrecision();

            if (request.Url.IsSet)
            {
                activity.Url = string.IsNullOrWhiteSpace(request.Url.Value) ? null : request.Url.Value.Trim();
            }

            if (request.Place.IsSet)
            {
                activity.Place = CourseText.Clean(request.Place.Value);
            }

            return null;
        }
    }
}
