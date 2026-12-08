// Pont Objective-C vers CoreSimulator (fiche 337). Tout passe par le runtime Objective-C
// (NSClassFromString, sélecteurs) : aucune édition de liens avec un cadriciel privé, et une
// exception levée par un mandataire distant devient une NSError au lieu d'arrêter l'aide.
#import <CoreGraphics/CoreGraphics.h>
#import <Foundation/Foundation.h>
#import <IOSurface/IOSurfaceRef.h>
#import <mach/mach.h>

NS_ASSUME_NONNULL_BEGIN

@interface BSDevice : NSObject

/// Charge CoreSimulator (une fois) et ouvre l'appareil `udid` de l'ensemble par défaut.
+ (nullable instancetype)openUDID:(NSString *)udid
                     developerDir:(NSString *)developerDir
                            error:(NSError **)error;

/// Version de CoreSimulator chargée (CFBundleVersion), ex. « 1155.4 ».
@property(class, nonatomic, readonly, nullable) NSString *coreSimulatorVersion;

/// État CoreSimulator (3 = démarré).
@property(nonatomic, readonly) unsigned long long state;
/// Taille de l'écran principal en pixels, et échelle (pixels par point).
@property(nonatomic, readonly) CGSize screenPixels;
@property(nonatomic, readonly) float screenScale;
@property(nonatomic, readonly) NSString *name;

/// Port Mach d'un service de l'appareil (espace de noms de l'appareil) ; MACH_PORT_NULL en cas d'échec.
- (mach_port_t)lookupService:(NSString *)service error:(NSError **)error;

/// Surface de l'écran principal, telle que le simulateur la tient à jour (lecture directe).
- (nullable IOSurfaceRef)copyMainSurfaceWithError:(NSError **)error CF_RETURNS_RETAINED;

/// Appelle `frame` à chaque image présentée et `surface` à chaque changement de surface, sur `queue`.
/// Rend un jeton à passer à `stopFrames:`, ou nil en cas d'échec.
- (nullable NSUUID *)startFramesOnQueue:(dispatch_queue_t)queue
                                  frame:(void (^)(void))frame
                                surface:(void (^)(IOSurfaceRef _Nullable))surface
                                  error:(NSError **)error;
- (void)stopFrames:(NSUUID *)token;

/// Appelle `handler` quand l'appareil change d'état (arrêt…), sur `queue`.
- (void)onStateChangeOnQueue:(dispatch_queue_t)queue handler:(void (^)(unsigned long long state))handler;

@end

NS_ASSUME_NONNULL_END
