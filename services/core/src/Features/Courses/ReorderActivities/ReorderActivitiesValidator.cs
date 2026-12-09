using FluentValidation;

namespace QuestClass.Core.Features.Courses.ReorderActivities
{
    public sealed class ReorderActivitiesValidator : AbstractValidator<ReorderActivitiesRequest>
    {
        public const string SendEveryId = "Send every activity id of the section once.";

        public ReorderActivitiesValidator()
        {
            RuleFor(request => request.ActivityIds)
                .NotNull()
                .WithMessage(SendEveryId);
        }
    }
}
