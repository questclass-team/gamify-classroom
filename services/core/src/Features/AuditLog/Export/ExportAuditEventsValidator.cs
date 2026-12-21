using FluentValidation;
using QuestClass.Core.Features.AuditLog.Shared;

namespace QuestClass.Core.Features.AuditLog.Export
{
    public sealed class ExportAuditEventsValidator : AbstractValidator<ExportAuditEventsRequest>
    {
        public ExportAuditEventsValidator()
        {
            Include(new AuditEventFilterValidator());
        }
    }
}
