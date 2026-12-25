using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.UpdateNote
{
    /// <summary>What depends on the stored note is checked by <see cref="UpdateNoteHandler"/>.</summary>
    public sealed class UpdateNoteValidator : AbstractValidator<UpdateNoteRequest>
    {
        public UpdateNoteValidator()
        {
            RuleFor(request => request.Text.Value)
                .RequiredText(Note.TextMaxLength, "The text")
                .OverridePropertyName("Text")
                .When(request => request.Text.IsSet);

            RuleFor(request => request.Date.Value)
                .Must(date => NoteRules.TryParseDate(date, out _))
                .WithMessage(NoteRules.DateMessage)
                .OverridePropertyName("Date");

            RuleFor(request => request.Time.Value)
                .Must(time => NoteRules.TryParseTime(time, out _))
                .WithMessage(NoteRules.TimeMessage)
                .OverridePropertyName("Time");

            RuleFor(request => request.Color.Value)
                .Must(color => NoteColors.All.Contains(color))
                .WithMessage(NoteRules.ColorMessage)
                .OverridePropertyName("Color")
                .When(request => request.Color.IsSet);

            RuleFor(request => request.Done.Value)
                .NotNull()
                .WithMessage("Done must be true or false.")
                .OverridePropertyName("Done")
                .When(request => request.Done.IsSet);
        }
    }
}
