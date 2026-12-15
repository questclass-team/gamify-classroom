namespace QuestClass.Core.Common.Game
{
    public static class GameServiceCollectionExtensions
    {
        /// <summary>Points sent to Game. Until SCRUM-103 lands nothing is sent (<see cref="DisabledGameRewards"/>).</summary>
        public static IServiceCollection AddGame(this IServiceCollection services)
        {
            services.AddSingleton<IGameRewards, DisabledGameRewards>();

            return services;
        }
    }
}
