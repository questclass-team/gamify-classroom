using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateFileActivity
{
    /// <remarks>The file itself is checked by the handler, which reads its first bytes.</remarks>
    public sealed class CreateFileActivityValidator : AbstractValidator<CreateFileActivityRequest>
    {
        public CreateFileActivityValidator()
        {
            RuleFor(request => request.Kind)
                .Equal(ActivityKinds.File)
                .WithMessage("Only a file activity is sent as multipart/form-data; send the others as JSON.");

            RuleFor(request => request.Title).RequiredText(CourseActivity.TitleMaxLength, "The title");
            RuleFor(request => request.Summary).OptionalText(CourseActivity.SummaryMaxLength, "The summary");
        }
    }
}
