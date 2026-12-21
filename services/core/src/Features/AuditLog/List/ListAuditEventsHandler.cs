using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.AuditLog.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.AuditLog.List
{
    /// <summary>The administrator reads the event log, newest first, one page at a time (NFR-02).</summary>
    public sealed class ListAuditEventsHandler
    {
        private readonly IAuditEventRepository _auditEventRepository;

        public ListAuditEventsHandler(IAuditEventRepository auditEventRepository)
        {
            _auditEventRepository = auditEventRepository;
        }

        /// <remarks><see cref="ListAuditEventsValidator"/> has already checked every value.</remarks>
        public async Task<Result<PagedResponse<AuditEventResponse>>> HandleAsync(
            ListAuditEventsRequest request,
            CancellationToken cancellationToken = default)
        {
            var filter = AuditEventFilterRules.ToFilter(request);

            if (!ListAuditEventsRequest.TryParseNumber(request.Page, 1, 1, int.MaxValue, out var page)
                || !ListAuditEventsRequest.TryParseNumber(
                    request.PageSize,
                    ListAuditEventsRequest.DefaultPageSize,
                    1,
                    ListAuditEventsRequest.MaxPageSize,
                    out var pageSize))
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            var result = await _auditEventRepository.SearchAsync(filter, page, pageSize, cancellationToken);

            return Result<PagedResponse<AuditEventResponse>>.Success(new PagedResponse<AuditEventResponse>(
                result.Items.Select(entry => entry.ToResponse()).ToList(),
                result.Total,
                page,
                pageSize));
        }
    }
}
