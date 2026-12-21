using FluentValidation;
using QuestClass.Core.Features.AuditLog.Shared;

namespace QuestClass.Core.Features.AuditLog.List
{
    public sealed class ListAuditEventsValidator : AbstractValidator<ListAuditEventsRequest>
    {
        public ListAuditEventsValidator()
        {
            Include(new AuditEventFilterValidator());

            RuleFor(request => request.Page)
                .Must(page => ListAuditEventsRequest.TryParseNumber(page, 1, 1, int.MaxValue, out _))
                .WithMessage("Page must be a whole number from 1.");

            RuleFor(request => request.PageSize)
                .Must(pageSize => ListAuditEventsRequest.TryParseNumber(
                    pageSize,
                    ListAuditEventsRequest.DefaultPageSize,
                    1,
                    ListAuditEventsRequest.MaxPageSize,
                    out _))
                .WithMessage($"PageSize must be from 1 to {ListAuditEventsRequest.MaxPageSize}.");
        }
    }
}
