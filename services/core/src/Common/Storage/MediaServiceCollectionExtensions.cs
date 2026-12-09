using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Storage
{
    public static class MediaServiceCollectionExtensions
    {
        /// <summary>Storage of uploaded files (course materials and banners) on the local disk.</summary>
        public static IServiceCollection AddMedia(this IServiceCollection services)
        {
            services
                .AddOptions<MediaOptions>()
                .BindConfiguration(MediaOptions.SectionName)
                .ValidateOnStart();

            services.AddSingleton<IValidateOptions<MediaOptions>, MediaOptionsValidator>();
            services.AddSingleton<IMediaStorage, LocalMediaStorage>();

            return services;
        }
    }
}
