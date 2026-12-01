using FluentValidation;
using QuestClass.Core.Features.Groups.Shared;

namespace QuestClass.Core.Features.Groups.Rename
{
    public sealed class RenameGroupValidator : AbstractValidator<RenameGroupRequest>
    {
        public RenameGroupValidator()
        {
            RuleFor(request => request.Name).ValidGroupName();
        }
    }
}
