using FluentValidation;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Users.ListAccounts
{
    public sealed class ListAccountsValidator : AbstractValidator<ListAccountsRequest>
    {
        public ListAccountsValidator()
        {
            RuleFor(request => request.Query)
                .MaximumLength(ListAccountsRequest.QueryMaxLength)
                .WithMessage($"The query may have at most {ListAccountsRequest.QueryMaxLength} characters.");

            RuleFor(request => request.Role)
                .Must(role => string.IsNullOrWhiteSpace(role) || RoleExtensions.TryParseApiName(role, out _))
                .WithMessage("Role must be admin, teacher or student.");

            RuleFor(request => request.LastLoginBefore)
                .Must(before => QueryValues.TryParseTime(before, out _))
                .WithMessage("LastLoginBefore must be an ISO 8601 date and time.")
                .DependentRules(() =>
                {
                    // Accounts that last signed in before a moment have signed in, so the two filters exclude each other.
                    RuleFor(request => request.LastLoginBefore)
                        .Must((request, before) => string.IsNullOrWhiteSpace(before)
                            || !ListAccountsRequest.TryParseFlag(request.NeverLoggedIn, out var never)
                            || !never)
                        .WithMessage("LastLoginBefore cannot be combined with NeverLoggedIn.");
                });

            RuleFor(request => request.NeverLoggedIn)
                .Must(never => ListAccountsRequest.TryParseFlag(never, out _))
                .WithMessage("NeverLoggedIn must be true or false.");

            RuleFor(request => request.Status)
                .Must(status => ListAccountsRequest.TryParseStatus(status, out _))
                .WithMessage("Status must be active or deleted.");

            RuleFor(request => request.Page)
                .Must(page => QueryValues.TryParseNumber(page, 1, 1, int.MaxValue, out _))
                .WithMessage("Page must be a whole number from 1.");

            RuleFor(request => request.PageSize)
                .Must(pageSize => QueryValues.TryParseNumber(
                    pageSize,
                    ListAccountsRequest.DefaultPageSize,
                    1,
                    ListAccountsRequest.MaxPageSize,
                    out _))
                .WithMessage($"PageSize must be from 1 to {ListAccountsRequest.MaxPageSize}.");
        }
    }
}
