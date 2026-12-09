using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateSection
{
    public sealed class UpdateSectionValidator : AbstractValidator<UpdateSectionRequest>
    {
        public UpdateSectionValidator()
        {
            RuleFor(request => request.Title)
                .RequiredText(CourseSection.TitleMaxLength, "The section title")
                .When(request => request.Title is not null);
            RuleFor(request => request.Summary).OptionalText(CourseSection.SummaryMaxLength, "The summary");
        }
    }
}
