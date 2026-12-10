using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateActivity
{
    /// <summary>
    /// Checks what can be checked without the stored activity. The rules that depend on its kind (a link needs its
    /// address, a meeting its start, the end after the start, an assignment its deadline and a maximum not below its
    /// grades) are checked by <see cref="UpdateActivityHandler"/>.
    /// </summary>
    public sealed class UpdateActivityValidator : AbstractValidator<UpdateActivityRequest>
    {
        public UpdateActivityValidator()
        {
            RuleFor(request => request.Title.Value)
                .RequiredText(CourseActivity.TitleMaxLength, "The title")
                .OverridePropertyName("Title")
                .When(request => request.Title.IsSet);

            RuleFor(request => request.Summary.Value)
                .OptionalText(CourseActivity.SummaryMaxLength, "The summary")
                .OverridePropertyName("Summary");

            RuleFor(request => request.Hidden.Value)
                .NotNull()
                .WithMessage("Hidden must be true or false.")
                .OverridePropertyName("Hidden")
                .When(request => request.Hidden.IsSet);

            RuleFor(request => request.Body.Value)
                .OptionalText(CourseActivity.BodyMaxLength, "The text")
                .OverridePropertyName("Body");

            RuleFor(request => request.MaxPoints.Value)
                .Must(AssignmentRules.IsMaxPoints)
                .WithMessage(AssignmentRules.MaxPointsMessage)
                .OverridePropertyName("MaxPoints")
                .When(request => request.MaxPoints.Value is not null);

            RuleFor(request => request.Url.Value)
                .Cascade(CascadeMode.Stop)
                .Must(url => url!.Trim().Length <= CourseActivity.UrlMaxLength)
                .WithMessage($"The address must not exceed {CourseActivity.UrlMaxLength} characters.")
                .Must(url => CourseText.IsHttpUrl(url!))
                .WithMessage("The address must start with http:// or https://.")
                .OverridePropertyName("Url")
                .When(request => !string.IsNullOrWhiteSpace(request.Url.Value));

            RuleFor(request => request.Place.Value)
                .OptionalText(CourseActivity.PlaceMaxLength, "The place")
                .OverridePropertyName("Place");

            RuleFor(request => request.SectionId.Value)
                .NotNull()
                .WithMessage("Send the id of the target section.")
                .OverridePropertyName("SectionId")
                .When(request => request.SectionId.IsSet);
        }
    }
}
