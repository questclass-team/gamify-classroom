using FluentValidation;
using QuestClass.Core.Features.Groups.Shared;

namespace QuestClass.Core.Features.Groups.Create
{
    public sealed class CreateGroupValidator : AbstractValidator<CreateGroupRequest>
    {
        public CreateGroupValidator()
        {
            RuleFor(request => request.Name).ValidGroupName();
        }
    }
}
