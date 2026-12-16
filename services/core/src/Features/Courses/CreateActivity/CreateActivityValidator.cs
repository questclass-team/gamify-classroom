using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateActivity
{
    public sealed class CreateActivityValidator : AbstractValidator<CreateActivityRequest>
    {
        public CreateActivityValidator()
        {
            RuleFor(request => request.Kind)
                .Must(kind => kind is ActivityKinds.Page or ActivityKinds.Link or ActivityKinds.Meeting
                    or ActivityKinds.Assignment or ActivityKinds.Quiz)
                .WithMessage(request => request.Kind == ActivityKinds.File
                    ? "A file activity is sent as multipart/form-data."
                    : "Kind must be page, link, meeting, assignment or quiz.");

            RuleFor(request => request.Title).RequiredText(CourseActivity.TitleMaxLength, "The title");
            RuleFor(request => request.Summary).OptionalText(CourseActivity.SummaryMaxLength, "The summary");

            When(request => request.Kind == ActivityKinds.Page, () =>
            {
                RuleFor(request => request.Body).OptionalText(CourseActivity.BodyMaxLength, "The page text");
            });

            When(request => request.Kind == ActivityKinds.Assignment, () =>
            {
                RuleFor(request => request.Body).OptionalText(CourseActivity.BodyMaxLength, "The instructions");

                RuleFor(request => request.DueAt)
                    .NotNull()
                    .WithMessage(AssignmentRules.DueAtRequired);

                RuleFor(request => request.MaxPoints)
                    .Must(AssignmentRules.IsMaxPoints)
                    .WithMessage(AssignmentRules.MaxPointsMessage);
            });

            When(request => request.Kind == ActivityKinds.Link, () =>
            {
                RuleFor(request => request.Url)
                    .Cascade(CascadeMode.Stop)
                    .Must(url => !string.IsNullOrWhiteSpace(url))
                    .WithMessage("The link address is required.")
                    .Must(url => url!.Trim().Length <= CourseActivity.UrlMaxLength)
                    .WithMessage($"The address must not exceed {CourseActivity.UrlMaxLength} characters.")
                    .Must(url => CourseText.IsHttpUrl(url!))
                    .WithMessage("The address must start with http:// or https://.");
            });

            When(request => request.Kind == ActivityKinds.Meeting, () =>
            {
                RuleFor(request => request.StartsAt)
                    .NotNull()
                    .WithMessage("Set when the meeting starts.");

                RuleFor(request => request.EndsAt)
                    .Must((request, endsAt) => endsAt is null || request.StartsAt is null || endsAt >= request.StartsAt)
                    .WithMessage("The meeting cannot end before it starts.");

                RuleFor(request => request.Place).OptionalText(CourseActivity.PlaceMaxLength, "The place");

                RuleFor(request => request.Url)
                    .Cascade(CascadeMode.Stop)
                    .Must(url => url!.Trim().Length <= CourseActivity.UrlMaxLength)
                    .WithMessage($"The address must not exceed {CourseActivity.UrlMaxLength} characters.")
                    .Must(url => CourseText.IsHttpUrl(url!))
                    .WithMessage("The address must start with http:// or https://.")
                    .When(request => !string.IsNullOrWhiteSpace(request.Url));
            });
        }
    }
}
