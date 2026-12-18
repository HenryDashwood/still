require "fileutils"
require "tmpdir"

# Fastlane discovers device families from pixel dimensions and locales from directories.
def with_still_screenshots(platform)
  files = {
    "ios" => {"iphone" => [1206, 2622], "ipad" => [2064, 2752]},
    "osx" => {"mac" => [1280, 800]}
  }.fetch(platform)
  Dir.mktmpdir("still-artwork") do |dir|
    locale = File.join(dir, "en-GB")
    FileUtils.mkdir_p(locale)
    files.each do |name, size|
      path = File.expand_path("../store/apple/#{name}.jpg", __dir__)
      dimensions = IO.popen(["/usr/bin/sips", "-g", "pixelWidth", "-g", "pixelHeight", path], &:read)
      actual = dimensions.scan(/pixel(?:Width|Height): (\d+)/).flatten.map(&:to_i)
      raise "Expected #{name}.jpg at #{size.join('x')}" unless actual == size
      FileUtils.cp(path, locale)
    end
    yield dir
  end
end
