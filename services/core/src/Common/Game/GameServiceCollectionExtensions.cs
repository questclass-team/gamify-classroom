using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Game
{
    public static class GameServiceCollectionExtensions
    {
        /// <summary>Points sent to Game over HTTP.</summary>
        public static IServiceCollection AddGame(this IServiceCollection services)
        {
            services
                .AddOptions<GameOptions>()
                .BindConfiguration(GameOptions.SectionName)
                .ValidateOnStart();

            services.AddSingleton<IValidateOptions<GameOptions>, GameOptionsValidator>();

            services.AddHttpClient<IGameRewards, HttpGameRewards>((provider, httpClient) =>
            {
                httpClient.BaseAddress = new Uri(provider.GetRequiredService<IOptions<GameOptions>>().Value.BaseUrl);
                httpClient.Timeout = HttpGameRewards.Timeout;
            });

            return services;
        }
    }
}
