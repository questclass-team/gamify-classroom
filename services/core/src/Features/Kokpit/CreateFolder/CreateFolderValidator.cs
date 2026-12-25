using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.CreateFolder
{
    /// <summary>Whether the name is free is checked by <see cref="CreateFolderHandler"/>.</summary>
    public sealed class CreateFolderValidator : AbstractValidator<CreateFolderRequest>
    {
        public CreateFolderValidator()
        {
            RuleFor(request => request.Name)
                .RequiredText(GroupFolder.NameMaxLength, "The name");

            RuleFor(request => request.Color)
                .Must(color => FolderColors.All.Contains(color))
                .WithMessage(FolderRules.ColorMessage);
        }
    }
}
