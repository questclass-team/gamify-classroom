using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateSection
{
    public sealed class CreateSectionValidator : AbstractValidator<CreateSectionRequest>
    {
        public CreateSectionValidator()
        {
            RuleFor(request => request.Title).RequiredText(CourseSection.TitleMaxLength, "The section title");
            RuleFor(request => request.Summary).OptionalText(CourseSection.SummaryMaxLength, "The summary");
        }
    }
}
