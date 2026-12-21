using QuestClass.Core.Features.Stats.GetAdminStats;

namespace QuestClass.Core.Features.Stats
{
    public static class StatsServiceCollectionExtensions
    {
        public static IServiceCollection AddStatsFeature(this IServiceCollection services)
        {
            services.AddScoped<GetAdminStatsHandler>();

            return services;
        }
    }
}
