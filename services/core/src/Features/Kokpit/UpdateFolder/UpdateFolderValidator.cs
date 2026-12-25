using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.UpdateFolder
{
    /// <summary>Whether the name is free is checked by <see cref="UpdateFolderHandler"/>.</summary>
    public sealed class UpdateFolderValidator : AbstractValidator<UpdateFolderRequest>
    {
        public UpdateFolderValidator()
        {
            RuleFor(request => request.Name.Value)
                .RequiredText(GroupFolder.NameMaxLength, "The name")
                .OverridePropertyName("Name")
                .When(request => request.Name.IsSet);

            RuleFor(request => request.Color.Value)
                .Must(color => FolderColors.All.Contains(color))
                .WithMessage(FolderRules.ColorMessage)
                .OverridePropertyName("Color")
                .When(request => request.Color.IsSet);
        }
    }
}
