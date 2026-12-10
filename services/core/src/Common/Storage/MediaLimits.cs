namespace QuestClass.Core.Common.Storage
{
    public static class MediaLimits
    {
        /// <summary>
        /// The largest upload request: a 20 MB file and its form fields. nginx allows the same
        /// (<c>client_max_body_size</c> in <c>infra/nginx/default.conf</c>); a larger request gets 413 before it is read.
        /// </summary>
        public const long RequestMaxBytes = 21 * 1024 * 1024;

        /// <summary>
        /// The largest hand-in request: five 20 MB files and the answer. nginx allows the same on the hand-in route
        /// only (<c>infra/nginx/default.conf</c>).
        /// </summary>
        public const long SubmissionRequestMaxBytes = 101 * 1024 * 1024;
    }
}
