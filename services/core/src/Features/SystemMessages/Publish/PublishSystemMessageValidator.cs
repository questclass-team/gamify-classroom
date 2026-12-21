using FluentValidation;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.SystemMessages.Publish
{
    /// <remarks>
    /// The rules that need the clock (expiresAt in the future, at most 30 days ahead) are checked by
    /// <see cref="PublishSystemMessageHandler"/>, which has it.
    /// </remarks>
    public sealed class PublishSystemMessageValidator : AbstractValidator<PublishSystemMessageRequest>
    {
        public PublishSystemMessageValidator()
        {
            RuleFor(request => request.Text)
                .Must(text => text is not null && text.Trim().Length is > 0 and <= SystemMessage.TextMaxLength)
                .WithMessage($"Text must be 1 to {SystemMessage.TextMaxLength} characters.");

            RuleFor(request => request.Level)
                .Must(level => level is not null && SystemMessageLevels.All.Contains(level))
                .WithMessage("Level must be \"info\" or \"warning\".");

            RuleFor(request => request.ExpiresAt)
                .NotNull()
                .WithMessage("ExpiresAt is required.");
        }
    }
}
