using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Time;
using QuestClass.Core.Features.AuditLog.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.AuditLog.Export
{
    /// <summary>The administrator downloads the event log, or the part the filters keep, as a CSV file.</summary>
    public sealed class ExportAuditEventsHandler
    {
        private readonly IAuditEventRepository _auditEventRepository;
        private readonly TimeProvider _timeProvider;

        public ExportAuditEventsHandler(IAuditEventRepository auditEventRepository, TimeProvider timeProvider)
        {
            _auditEventRepository = auditEventRepository;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="ExportAuditEventsValidator"/> has already checked the filters.</remarks>
        public async Task<Result<AuditEventExport>> HandleAsync(
            ExportAuditEventsRequest request,
            CancellationToken cancellationToken = default)
        {
            var entries = await _auditEventRepository.ListAsync(
                AuditEventFilterRules.ToFilter(request),
                cancellationToken);

            return Result<AuditEventExport>.Success(new AuditEventExport(
                AuditEventCsv.Build(entries),
                $"zdarzenia-{PolishTime.Today(_timeProvider)}.csv"));
        }
    }

    public sealed record AuditEventExport(byte[] Content, string FileName);
}
