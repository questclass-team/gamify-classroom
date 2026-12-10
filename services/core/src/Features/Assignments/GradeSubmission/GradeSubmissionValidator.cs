using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Assignments.GradeSubmission
{
    /// <summary>
    /// A whole, non-negative number of points and a comment of a sensible length. The upper bound is the assignment's
    /// maximum, checked by <see cref="GradeSubmissionHandler"/>.
    /// </summary>
    public sealed class GradeSubmissionValidator : AbstractValidator<GradeSubmissionRequest>
    {
        public const string PointsMessage = "Points must be a whole number from 0 to the assignment's maximum.";

        public GradeSubmissionValidator()
        {
            RuleFor(request => request.Points)
                .Must(points => points is >= 0 && points == decimal.Truncate(points.Value))
                .WithMessage(PointsMessage);

            RuleFor(request => request.Feedback).OptionalText(AssignmentSubmission.FeedbackMaxLength, "The comment");
        }
    }
}
