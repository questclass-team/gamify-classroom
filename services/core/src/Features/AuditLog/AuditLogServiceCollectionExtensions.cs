using QuestClass.Core.Features.AuditLog.Export;
using QuestClass.Core.Features.AuditLog.List;

namespace QuestClass.Core.Features.AuditLog
{
    public static class AuditLogServiceCollectionExtensions
    {
        public static IServiceCollection AddAuditLogFeature(this IServiceCollection services)
        {
            services.AddScoped<ListAuditEventsHandler>();
            services.AddScoped<ExportAuditEventsHandler>();

            return services;
        }
    }
}
