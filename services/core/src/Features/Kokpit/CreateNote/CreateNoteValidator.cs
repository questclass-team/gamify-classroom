using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.CreateNote
{
    /// <summary>The group and the activity are checked by <see cref="CreateNoteHandler"/>.</summary>
    public sealed class CreateNoteValidator : AbstractValidator<CreateNoteRequest>
    {
        public CreateNoteValidator()
        {
            RuleFor(request => request.Text)
                .RequiredText(Note.TextMaxLength, "The text");

            RuleFor(request => request.Date)
                .Must(date => NoteRules.TryParseDate(date, out _))
                .WithMessage(NoteRules.DateMessage);

            RuleFor(request => request.Time)
                .Must(time => NoteRules.TryParseTime(time, out _))
                .WithMessage(NoteRules.TimeMessage);

            RuleFor(request => request.Color)
                .Must(color => NoteColors.All.Contains(color))
                .WithMessage(NoteRules.ColorMessage);
        }
    }
}
