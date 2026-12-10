using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Assignments.SubmitWork
{
    /// <summary>The answer's length. The files need the stored hand-in and their content: <see cref="SubmitWorkHandler"/>.</summary>
    public sealed class SubmitWorkValidator : AbstractValidator<SubmitWorkRequest>
    {
        public SubmitWorkValidator()
        {
            RuleFor(request => request.Text).OptionalText(AssignmentSubmission.TextMaxLength, "The answer");
        }
    }
}
