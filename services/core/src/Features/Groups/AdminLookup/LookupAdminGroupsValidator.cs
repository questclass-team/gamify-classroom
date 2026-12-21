using FluentValidation;

namespace QuestClass.Core.Features.Groups.AdminLookup
{
    public sealed class LookupAdminGroupsValidator : AbstractValidator<LookupAdminGroupsRequest>
    {
        public LookupAdminGroupsValidator()
        {
            RuleFor(request => request.Ids)
                .Must(ids => LookupAdminGroupsRequest.SplitIds(ids).Count is > 0 and <= LookupAdminGroupsRequest.MaxIds)
                .WithMessage($"Give 1 to {LookupAdminGroupsRequest.MaxIds} group ids.");
        }
    }
}
