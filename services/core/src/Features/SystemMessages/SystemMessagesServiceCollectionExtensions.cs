using QuestClass.Core.Features.SystemMessages.Get;
using QuestClass.Core.Features.SystemMessages.Publish;
using QuestClass.Core.Features.SystemMessages.Remove;

namespace QuestClass.Core.Features.SystemMessages
{
    public static class SystemMessagesServiceCollectionExtensions
    {
        public static IServiceCollection AddSystemMessagesFeature(this IServiceCollection services)
        {
            services.AddScoped<GetSystemMessageHandler>();
            services.AddScoped<PublishSystemMessageHandler>();
            services.AddScoped<RemoveSystemMessageHandler>();

            return services;
        }
    }
}
